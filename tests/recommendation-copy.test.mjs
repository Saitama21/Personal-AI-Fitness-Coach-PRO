import test from "node:test";
import assert from "node:assert/strict";
import { analyzeWorkout } from "../public/engine/plan-engine.js";
import { formatWorkoutAdvice, recordedLoadKind, sameRecordedLoad } from "../public/engine/recommendation-copy.js";
import { localCoachReply } from "../public/coach-local.js";

const variants = [
  ["bodyweight", ["bodyweight","chair"], "повт.", 0, "Закрепить текущий уровень", "Усложнить упражнение", "Снизить нагрузку"],
  ["time", ["bodyweight"], "сек.", 0, "Закрепить время удержания", "Увеличить время удержания", "Сократить время удержания"],
  ["resistance", ["band","band_anchor"], "повт.", 0, "Сохранить сопротивление", "Увеличить сопротивление", "Снизить сопротивление"],
  ["resistance", ["machine"], "кг", 25, "Сохранить сопротивление", "Увеличить сопротивление", "Снизить сопротивление"],
  ["weight", ["dumbbells","bench"], "кг", 12, "Оставить вес", "Добавить вес", "Снизить рабочий вес"],
];
const entry = ([kind, equipmentUsed, unit, weight], changes = {}) => {
  const min = unit === "сек." ? 20 : 8;
  return { exerciseId:"test_"+equipmentUsed[0], name:"Тест "+kind, equipmentUsed, unit,
    rpe:7, rpeRecorded:true, repRange:{min,max:min+4}, baseWeight:weight,
    sets:[{reps:min+4,weight,done:true}], ...changes };
};
function scenario(entries, extras) {
  const log = {id:"session",entries,status:"completed",...extras};
  const analysis = {...analyzeWorkout(log),workoutId:log.id};
  return {analysis, log, ...formatWorkoutAdvice(analysis,log)};
}

for (const def of variants) test("recorded load: "+def.slice(0,3).flat().join(" / "), () => {
  const [kind,,,weight,keep,up,down] = def;
  const e = entry(def);
  assert.equal(recordedLoadKind(e),kind);
  for (const [scenarioName, args, expected, engineStrategy] of [
    ["maintain",{rpe:null,rpeRecorded:false},keep,"maintain"],
    ["progress",{},up,weight ? "increase_load" : "increase_difficulty"],
    ["reduce",{rpe:10},down,"reduce"],
    ["below min",{sets:[{reps:4,weight,done:true}]},"","maintain"],
    ["reps or duration",{sets:[{reps:e.repRange.min+1,weight,done:true}]},kind==="time"?up:"Добавить повторения","add_reps"],
  ]) {
    const result = scenario([{...e,...args}]);
    const [rec] = result.recommendations;
    assert.equal(rec.strategy,engineStrategy,scenarioName);
    assert.equal(rec.nextWeight,result.analysis.recommendations[0].nextWeight);
    if (expected) assert.equal(rec.action,expected,scenarioName);
    const copy = [rec.action,rec.note,result.summary].join(" ");
    if (kind !== "weight") assert.doesNotMatch(copy,/\bkg\b|вес|отягощен/i);
    if (kind === "time") assert.match(rec.note,/положени.*тела/);
    if (kind === "bodyweight" || kind === "time") assert.equal(rec.displayLoad,null);
  }
  const deload = scenario([e],{phase:"deload"}).recommendations[0];
  assert.equal(deload.action,"Сохранить разгрузку");
  assert.match(scenario([{...e,pain:6}]).recommendations[0].note,/останови болезненное движение/);
});

test("mixed, fallback and incomplete logs stay local, conservative and intact", () => {
  const entries = variants.map(v=>entry(v));
  // Two recorded executions of the same ID after a swap; their modes differ.
  entries[0].exerciseId=entries[4].exerciseId;
  const mixed = scenario(entries);
  const before = JSON.stringify([mixed.analysis,mixed.log]);
  assert.deepEqual(mixed.recommendations.map(r=>r.action),variants.map(v=>v[5]));
  assert.equal(JSON.stringify([mixed.analysis,mixed.log]),before);
  assert.equal(sameRecordedLoad(entries[0],entries[4]),false);
  const unknown=scenario([{...entries[4],equipmentUsed:null}]);
  assert.equal(unknown.headline,"Недостаточно данных");
  assert.equal(unknown.recommendations[0].action,"Недостаточно данных");
  const stale = formatWorkoutAdvice(mixed.analysis,{...mixed.log,id:"different"});
  assert.ok(stale.recommendations.every(r=>!r.suggestsProgress && r.displayLoad===null));
  const incomplete=scenario(entries,{status:"incomplete"});
  assert.equal(incomplete.headline,"Недостаточно данных");
  assert.deepEqual(incomplete.recommendations,[]);
  const uncertain=scenario([{...entries[1],rpeRecorded:undefined}]);
  assert.equal(uncertain.recommendations[0].suggestsProgress,false);
});

test("coach uses displayed recommendation without appending a generic weight message", () => {
  const result=scenario([entry(variants[0],{rpe:null,rpeRecorded:false})]);
  const question="Когда увеличить вес: Тест bodyweight?";
  const answer=localCoachReply(question,{latestLog:result.log,latestAnalysis:result.analysis}).text;
  assert.match(answer,/Сохрани текущий вариант упражнения\. Выполняй повторения плавно, с устойчивой техникой\./);
  assert.doesNotMatch(answer,/вес/i);
  const stale = localCoachReply(question,{latestLog:{...result.log,id:"another"},latestAnalysis:result.analysis}).text;
  assert.match(stale,/Недостаточно данных/);
});

test("time-based dynamic exercise uses work time, not hold instructions", () => {
  const e=entry(variants[1], {exerciseId:"treadmill_walk",equipmentUsed:["machine"]});
  const result=scenario([e]).recommendations[0];
  assert.equal(result.action,"Увеличить время работы");
  assert.match(result.note,/темпе и технике/);
  assert.doesNotMatch(result.note,/удержан|вес/i);
});

test("catalogue uses measured resistance, not a planned estimate or a guessed missing load", () => {
  const e = entry(variants[3], {exerciseId:"pallof_press",equipmentUsed:["cable"],baseWeight:0,
    repRange:{min:8,max:10},sets:Array.from({length:3},()=>({reps:10,weight:15,done:true}))});
  const cat = {catalogId:"diana-gym-abdominal-control"};
  const [raise] = scenario([e],cat).recommendations;
  assert.deepEqual([raise.action,raise.nextWeight,raise.displayLoad], ["Увеличить сопротивление",16,"16 кг"]);
  const [keep] = scenario([e],{...cat,readiness:{sleep:5,energy:5,mood:5}}).recommendations;
  assert.deepEqual([keep.action,keep.displayLoad],["Сохранить сопротивление","15 кг"]);
  const [reduce] = scenario([{...e,rpe:10}],cat).recommendations;
  assert.deepEqual([reduce.action,reduce.displayLoad],["Снизить сопротивление","14 кг"]);
  const missing = scenario([{...e,sets:e.sets.map(s=>({...s,weight:0}))}],cat);
  assert.match(missing.recommendations[0].note,/подтверждённая нагрузка в кг/);
  assert.equal(missing.recommendations[0].suggestsProgress,false);
  assert.equal(missing.recommendations[0].displayLoad,null);
  const mixed = scenario([{...e,sets:e.sets.map((s,i)=>({...s,weight:i===2?12:15}))}],cat);
  assert.equal(mixed.recommendations[0].suggestsProgress,false);
});

test("loaded carries keep seconds and kilograms independent, also on old logs without weight", () => {
  for(const exerciseId of ["suitcase_carry","farmer_walk"]){
    const e=entry(["duration",["dumbbells"],"сек.",12],{exerciseId,sets:[{reps:24,weight:12,done:true}]});
    const result=scenario([e]);
    assert.equal(result.analysis.metrics.volume,0);
    assert.equal(result.recommendations[0].action,"Увеличить время работы");
    assert.match(result.recommendations[0].note,/Оставь прежний вес/);
    assert.equal(result.recommendations[0].displayLoad,null);
    const old=scenario([{...e,sets:[{reps:24,weight:0,done:true}]}]);
    assert.equal(old.recommendations[0].action,"Недостаточно данных");
    assert.equal(old.recommendations[0].suggestsProgress,false);
    assert.equal(sameRecordedLoad(e,{...e,equipmentUsed:[]}),false);
  }
});
