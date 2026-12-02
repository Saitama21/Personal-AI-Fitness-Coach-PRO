import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const read = name => JSON.parse(readFileSync(new URL("../" + name, import.meta.url), "utf8"));
const catalogDir = new URL("../content/workout-catalog/", import.meta.url);
const base = read("public/data/catalog-v2.json").cards;
const expansion = read("public/data/catalog-expansion-v1.json").cards;
const exercises = new Map(read("public/data/exercises-v2.json").exercises.map(e => [e.id,e]));
const source = new Map(readdirSync(catalogDir).filter(f => /^batch-\d{3}\.json$/.test(f))
  .flatMap(f => JSON.parse(readFileSync(new URL(f,catalogDir),"utf8")).cards).map(c => [c.id,c]));
const ledger = new Map();
for (const f of readdirSync(catalogDir).filter(f => /^review-\d{3}\.json$/.test(f))) {
  for (const r of JSON.parse(readFileSync(new URL(f,catalogDir),"utf8")).reviews){
    assert.ok(!ledger.has(r.id),"duplicate editorial record "+r.id);
    ledger.set(r.id,r);
  }
}
const ids = new Set(), allSets = new Set(), coverage = new Map(), near = [];
const countAxes = rows => Object.fromEntries(Object.entries({
  location: rows.map(x=>x.w.location??"не размечено"),
  difficulty: rows.map(x=>x.w.difficulty),
  duration: rows.map(x=>x.w.durationMinutes<15?"<15":x.w.durationMinutes<30?"15–29":"≥30"),
  equipment: rows.flatMap(x=>x.w.equipment.length?x.w.equipment:["bodyweight"]),
  goal: rows.map(x=>x.w.goal??"не размечено"),
  movement: rows.flatMap(x=>[...x.family]),
}).map(([name,values])=>[name,Object.fromEntries([...values.reduce((m,v)=>m.set(v,(m.get(v)??0)+1),new Map())].sort())]));
const jaccard = (a,b) => {
  const union = new Set([...a,...b]);
  return union.size ? [...a].filter(v => b.has(v)).length / union.size : 0;
};
const topKeys = a => [...a].sort().join("|");
function descriptor(w){
  const raw = source.get(w.id);
  const main = w.exercises.filter((e,i) => !raw || (raw.steps[i]?.phase ?? "main") === "main");
  const ids = new Set(main.map(x=>x.exerciseId));
  const estimate = x => {
    const timed = x.holdSecondsMax != null;
    return (timed ? x.holdSecondsMax : x.repsMax * 3) * x.sets * (x.perSide ? 2 : 1);
  };
  const effort = main.reduce((a,x)=>a+estimate(x),0);
  // Coarse movement families are used ONLY to flag comparable sessions,
  // never to decide that two exercises are interchangeable.
  const family = new Set(main.map(x=>exercises.get(x.exerciseId)?.movementPattern ?? x.exerciseId));
  return {w,main,ids,effort,family};
}
const shaped = [...base,...expansion].map(descriptor);
for (const [i,row] of shaped.entries()){
  const {w,ids: mainIds} = row;
  const raw = source.get(w.id);
  assert.ok(!ids.has(w.id),"duplicate workout id "+w.id); ids.add(w.id);
  const set = topKeys(w.exercises.map(x=>x.exerciseId));
  assert.ok(!allSets.has(set),"exact unordered selection repeats "+w.id);allSets.add(set);
  for (const e of w.exercises) assert.ok(exercises.has(e.exerciseId),w.id+" -> "+e.exerciseId);
  if (!raw || !w.batch || w.batch<2) continue;
  const verified = ledger.get(w.id);
  assert.ok(verified?.reviewed && verified.contents?.length>=25 && verified.cover?.length>=16, w.id+" missing editorial pass");
  assert.ok(raw.steps.every(s=>["warmup","main","cooldown"].includes(s.phase)),w.id+" must explicit phase");
  const order = raw.steps.map(s=>["warmup","main","cooldown"].indexOf(s.phase));
  assert.ok(order.every((n,k)=>k===0||n>=order[k-1]),w.id+" phase order");
  assert.ok(mainIds.has(raw.hero),w.id+" cover not from main phase");
  assert.ok(w.equipment.every(e=>e!=="bodyweight"),w.id+" unnecessary equipment tag");

  for(const [j,e] of w.exercises.entries()){
    const meta=exercises.get(e.exerciseId);
    assert.ok(meta.requiredEquipmentOptions.some(options=>topKeys(options)===topKeys(e.equipmentUsed)),w.id+" incompatible equipment: "+e.exerciseId);
    if(typeof meta.perSide==="boolean")assert.equal(e.perSide,meta.perSide,w.id+" sides: "+e.exerciseId);
    assert.equal(e.holdSecondsMin!=null,meta.unit==="сек.",w.id+" timing: "+e.exerciseId);
    assert.ok(e.sets<=8&&e.restSeconds<=300,w.id+" unreviewed loading outlier "+e.exerciseId);
  }
  const boundedSecs = w.exercises.reduce((sum,e)=>sum + e.sets*(e.holdSecondsMax??e.repsMax*3)*(e.perSide?2:1) + (e.sets-1)*e.restSeconds+45,0);
  assert.equal(w.durationMinutes,Math.ceil(boundedSecs/60)+(w.warmupMinutes||0)+(w.cooldownMinutes||0),w.id+" mismatched estimate");
  for (const old of shaped.slice(0,i)){
    const exact = jaccard(row.ids,old.ids), movement = jaccard(row.family,old.family);
    if (exact>=.74||movement===1&&exact>=.33){
      const relativeChange = Math.abs(row.effort-old.effort)/Math.max(row.effort,old.effort,1);
      near.push({id:w.id,other:old.w.id,score:Number(exact.toFixed(2)),sameMovementFamilies:movement===1,secondsDifference:Math.abs(row.effort-old.effort)});
      // Relabelled main block gets flagged even if a prep/final move differs.
      if(exact===1) {
        const a = row.main.map(x=>[x.exerciseId,x.sets,x.repsMin,x.holdSecondsMin,x.restSeconds,x.rpeTarget]).sort();
        const b = old.main.map(x=>[x.exerciseId,x.sets,x.repsMin,x.holdSecondsMin,x.restSeconds,x.rpeTarget]).sort();
        assert.ok(!isDeepStrictEqual(a,b)&&relativeChange>=.2,w.id+" repeats main session "+old.w.id);
      }
    }
  }
  const key=[w.location,w.difficulty,w.durationMinutes<15?"<15":w.durationMinutes<30?"15–29":"≥30",...(w.equipment.length?w.equipment:["bodyweight"])].join(" | ");
  coverage.set(key,(coverage.get(key)??0)+1);
}
const prior=shaped.filter(x=>!x.w.batch||x.w.batch===1);
const out={baseline:prior.length,working:shaped.length,added:ledger.size,reviewCandidates:near,
  coverageBefore:countAxes(prior),coverageWorking:countAxes(shaped),checkpointLocationsAndGear:Object.fromEntries([...coverage].sort())};
assert.equal(ledger.size,expansion.filter(x=>x.batch>=2).length,"editorial checkpoint count");
if(process.argv.includes("--check")) console.log("PASS workout quality:",out.baseline,"+",out.added,", near cases:",near.length);
else console.log(JSON.stringify(out,null,2));
