import test from "node:test";
import assert from "node:assert/strict";
import { GOALS } from "../public/engine/program-rules.js";
import { exerciseList } from "../src/exercises.js";
import { generatePlan, analyzeWorkout, validatePlanProfile, normalizePlanProfile, resolveExerciseEquipment, canPerformExercise } from "../src/plan-engine.js";

const profile = { age: 35, height: 182, weight: 70, goal:"wellness", level:"beginner", duration:45, daysPerWeek:3 };
const days = {2:[0,6],3:[0,3,6],4:[0,2,3,6],5:[0,1,3,4,6]};
const meta = new Map(exerciseList.map(item=>[item.id,item]));
const all = (plan) => plan.weeks.flatMap(week=>week.workouts);
const isPull = (exercise)=>["horizontal_pull","vertical_pull"].includes(exercise.movementPattern);
const byGear = [
  [], ["dumbbells"], ["barbell"], ["kettlebell"], ["double_kettlebell"],
  ["band"], ["band","band_anchor","band_high_anchor"], ["pullup_bar"], ["parallel_bars"], ["bench"],
  ["cable"], ["machine"], ["gym"], ["band","kettlebell","dumbbells","bench","pullup_bar"],
  ["suspension_trainer","slam_ball"], ["chair","mini_band","stable_support"]
];

test("planner matrix: all goals, levels, 2–5 days, 30/45/60 min and 16 actual equipment combinations",()=>{
  let combinations=0;
  for (const goal of Object.keys(GOALS))
    for (const level of ["beginner","intermediate","advanced"])
      for(const daysPerWeek of [2,3,4,5])
        for(const duration of [30,45,60])
          for(const equipment of byGear) {
            const params={...profile,goal,level,daysPerWeek,duration,equipment,trainingDays:days[daysPerWeek]};
            const plan=generatePlan(params);
            const context=[goal,level,daysPerWeek,duration,equipment].join("/");
            assert.equal(plan.weeks.length,8,context);
            assert.equal(plan.workouts.filter(w=>w.status==="today").length,1,context);
            for(const week of plan.weeks){
              assert.deepEqual(week.workouts.map(w=>w.dayIndex),days[daysPerWeek],context);
              for(const workout of week.workouts){
                assert.ok(workout.exercises.length>=3 && workout.exercises.length<=(duration===30?4:duration===45?5:6),context);
                assert.ok(workout.estimatedDuration>0&&workout.estimatedDuration<=duration,context);
                assert.equal(new Set(workout.exercises.map(e=>e.id)).size,workout.exercises.length,context);
                for(const exercise of workout.exercises){
                  assert.ok(meta.has(exercise.id),exercise.id);
                  assert.ok(exercise.equipmentUsed.every(item=>normalizePlanProfile(params).equipment.includes(item)),exercise.id);
                  assert.ok(exercise.sets>=1 && exercise.rest>0 && exercise.repRange.max>=exercise.repRange.min,exercise.id);
                }
              }
            }
            assert.ok(plan.weeks[7].prescription.totalSets<=plan.weeks[6].prescription.totalSets,context);
            if(plan.coverage.status==="complete") assert.ok(plan.weeks.every(w=>w.workouts.some(o=>o.exercises.some(isPull))),context);
            combinations++;
          }
  assert.equal(combinations,4608);
});

test("floor-only gets real sessions with shoulders and core, never credits a fake pull or invents props",()=>{
  const plan=generatePlan({...profile,goal:"posture",duration:30,daysPerWeek:2,equipment:["bodyweight"]});
  assert.equal(plan.schemeId,"floor_only");
  assert.equal(plan.coverage.status,"limited");
  assert.equal(plan.coverage.variant,"floor_only");
  assert.equal(plan.coverage.missingRequiredSlotCount,0);
  assert.deepEqual(plan.coverage.missingGroups.map(group=>group.id),["pull"]);
  assert.match(plan.coverage.note,/не заменяет тягу/);
  for(const week of plan.weeks){
    const entries=week.workouts.flatMap(w=>w.exercises);
    assert.ok(entries.some(e=>e.movementPattern==="scapular_pull"));
    assert.ok(entries.some(e=>e.role==="core"));
    assert.ok(entries.some(e=>e.movementPattern==="horizontal_push"));
    assert.ok(!entries.some(e=>isPull(e)||["incline_pushup","decline_pushup","step_up"].includes(e.id)));
  }
});

test("5 kg fixed dumbbells have a genuine no-bench horizontal row, no vertical pull or phantom weight",()=>{
  const plan=generatePlan({...profile,equipment:["dumbbells"],dumbbellMode:"fixed",maxDumbbellKg:"5"});
  const independentRow=meta.get("dumbbell_bent_over_row");
  // Standalone-engine test remains valid before installing reviewed cards.
  // Once installed, an actual bench-free row must be planned every week.
  assert.equal(plan.coverage.status, independentRow ? "complete" : "limited");
  assert.equal(canPerformExercise(meta.get("dumbbell_row"),{...profile,equipment:["dumbbells"]}),false);
  for(const week of plan.weeks){
    const allEntries=week.workouts.flatMap(w=>w.exercises);
    if(independentRow) assert.ok(allEntries.some(e=>e.id===independentRow.id && e.movementPattern==="horizontal_pull" && e.equipmentUsed.length===1 && e.equipmentUsed[0]==="dumbbells"));
    else assert.equal(allEntries.some(isPull),false);
    assert.ok(!allEntries.some(e=>e.movementPattern==="vertical_pull"));
    assert.ok(allEntries.filter(e=>e.equipmentUsed.includes("dumbbells") && e.unit==="кг").every(e=>e.plannedWeight===5 && e.suggestedWeight===5));
  }
  const adjustable=generatePlan({...profile,level:"advanced",equipment:["dumbbells"],dumbbellMode:"adjustable",maxDumbbellKg:"2,5"});
  assert.ok(all(adjustable).flatMap(w=>w.exercises).filter(e=>e.equipmentUsed.includes("dumbbells")&&e.unit==="кг").every(e=>e.plannedWeight<=2.5&&e.suggestedWeight<=2.5));
  const tooHeavy={...profile,equipment:["dumbbells"],dumbbellMode:"fixed",maxDumbbellKg:80};
  assert.equal(canPerformExercise(meta.get("dumbbell_row"),tooHeavy),false);
  assert.equal(generatePlan(tooHeavy).coverage.variant,"limited_pull");
});

test("location cannot imply gear; band anchors are separate, and machine loads ignore dumbbell cap",()=>{
  const plan=generatePlan({...profile,trainingLocation:"gym",equipment:[]});
  assert.equal(plan.coverage.variant,"floor_only");
  for(const [id,equipment,required] of [
    ["inverted_row",["machine"],"fixed_bar"],["hip_thrust",["dumbbells"],"bench"],
    ["step_up",["stable_support"],"step"],["triceps_kickback",["dumbbells"],"stable_support"]
  ]){
    assert.equal(canPerformExercise(meta.get(id),{equipment}),false,id);
    assert.equal(canPerformExercise(meta.get(id),{equipment:[...equipment,required]}),true,id);
  }
  const machine=meta.get("lat_pulldown");
  assert.deepEqual(resolveExerciseEquipment(machine,{equipment:["machine","dumbbells"]}),["machine"]);
  const combination=all(generatePlan({...profile,level:"advanced",equipment:["machine","dumbbells"],dumbbellMode:"fixed",maxDumbbellKg:1})).flatMap(w=>w.exercises);
  assert.ok(combination.some(e=>e.equipmentUsed.includes("machine")&&e.unit==="кг"&&e.plannedWeight>1));
  const noBand=normalizePlanProfile({equipment:["band_anchor","band_high_anchor"]});
  assert.deepEqual(noBand.equipment,["bodyweight"]);
  for(const [id,anchor] of [["band_anchored_row","band_anchor"],["band_anchored_pulldown","band_high_anchor"]]) {
    const row=meta.get(id);
    if(!row) continue;
    assert.equal(canPerformExercise(row,{equipment:["band"]}),false);
    assert.equal(canPerformExercise(row,{equipment:[anchor]}),false);
    assert.equal(canPerformExercise(row,{equipment:["band",anchor]}),true);
  }
});

test("profile validation retains custom properties, exact days and decimals, rejects malformed inputs",()=>{
  const input={...profile,focus:"upper",equipment:["dumbbells","dumbbells","unsupported"],trainingDays:[6,1,3],dumbbellMode:"adjustable",maxDumbbellKg:"7,5",custom:"keep"};
  assert.deepEqual(validatePlanProfile(input),[]);
  const normalized=normalizePlanProfile(input);
  assert.deepEqual(normalized.trainingDays,[1,3,6]);
  assert.deepEqual(normalized.equipment,["dumbbells","bodyweight"]);
  assert.equal(normalized.custom,"keep");
  assert.equal(normalized.maxDumbbellKg,7.5);
  for(const changes of [{trainingDays:[0,0,1]},{trainingDays:["",2,3]},{daysPerWeek:6},{goal:"toString"},{level:"constructor"},{duration:500},{weight:"text"},{age:13},{maxDumbbellKg:81},{dumbbellMode:"invalid"}])
    assert.ok(validatePlanProfile({...input,...changes}).length,JSON.stringify(changes));
  assert.ok(validatePlanProfile(null).length);
});

test("progression honors fixed/adjustable caps, evidence, pain precedence and deload phase",()=>{
  const readiness={sleep:8,energy:8,mood:8};
  const entry={exerciseId:"dumbbell_row",unit:"кг",weight:5,baseWeight:5,rpe:7,repRange:{min:8,max:12},
    sets:[{done:true,reps:12,weight:5},{done:true,reps:12,weight:5}],equipmentUsed:["dumbbells"]};
  const run=(patch={},context={})=>analyzeWorkout({entries:[{...entry,...patch}],readiness,...context});
  for(const dumbbellMode of ["fixed","adjustable"]){
    const limited=run({dumbbellMode,maxDumbbellKg:5});
    assert.equal(limited.state,"maintain");
    assert.equal(limited.recommendations[0].nextWeight,5);
  }
  const available=run({dumbbellMode:"adjustable",maxDumbbellKg:6});
  assert.equal(available.state,"progress");
  assert.equal(available.recommendations[0].nextWeight,6);
  const reduceFixed=run({dumbbellMode:"fixed",maxDumbbellKg:5,rpe:10});
  assert.equal(reduceFixed.recommendations[0].nextWeight,null);
  assert.equal(run({}, {phase:"deload"}).state,"maintain");
  assert.equal(run({pain:7},{phase:"deload"}).recommendations[0].strategy,"replace");
  assert.equal(run({},{status:"incomplete"}).state,"insufficient");
  const past={...entry,rpe:10};
  const irrelevant=[
    {status:"incomplete",entries:[past]}, {status:"completed",entries:[{...past,equipmentUsed:["machine"]}]},
    {status:"completed",entries:[{...past,rpeRecorded:false}]}
  ];
  assert.equal(run({},{history:irrelevant}).state,"progress");
  const evidence=Array.from({length:2},()=>({status:"completed",entries:[past]}));
  assert.equal(run({},{history:evidence}).state,"deload");
});

test("posture has weekly pulling and posterior shoulder work at 30 min; adjacent schedules recover",()=>{
  const plan=generatePlan({...profile,goal:"posture",duration:30,equipment:["machine"],daysPerWeek:2,trainingDays:[0,6]});
  assert.equal(plan.coverage.status,"complete");
  for(const week of plan.weeks){
    assert.ok(week.workouts[0].recovery);
    assert.equal(week.workouts[1].recovery,false);
    assert.ok(week.workouts[0].exercises.every(e=>e.rpeTarget<=7));
    assert.ok(week.workouts.flatMap(w=>w.exercises).some(e=>["scapular_pull","horizontal_abduction"].includes(e.movementPattern)));
  }
  const rebuilding=generatePlan({...profile,goal:"return",level:"advanced",equipment:["gym"]});
  assert.ok(all(rebuilding).flatMap(w=>w.exercises).every(e=>e.rpeTarget<=7));
});
