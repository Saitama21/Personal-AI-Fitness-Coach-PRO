import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { auditLegacyWorkoutFocus, workoutFocus } from "../scripts/workout-catalog-focus.mjs";
import { defaultFilters, filterCatalog, workoutFocusLabel, catalogWorkout } from "../public/catalog.js";
import { resolveWorkoutPhoto } from "../public/exercise-cards.js";
import { catalogResults, detailView } from "../public/forma-v2.js";

const json = path => JSON.parse(readFileSync(new URL("../"+path,import.meta.url)));
const content = json("content/workout-catalog/batch-001.json").cards;
const legacy = json("public/data/catalog-v2.json").cards;
const exerciseCards = json("public/data/exercise-cards.json").cards;
const technique = new Map(exerciseCards.map(c=>[c.id,c]));
const library = new Map(json("public/data/exercises-v2.json").exercises.map(c=>[c.id,c]));
const cycle = content.find(c=>c.id==="exp001-cycle-easy");
const mockedCycle = () => ({
  ...cycle, ...workoutFocus(cycle,technique), batch:1, durationMinutes:20, warmupMinutes:4,
  trainerId:"diana", trainerName:"Диана", equipment:["upright_cycle"],
  cover:{src:"/assets/workouts/exp001-cycle-easy-cover.webp",exerciseId:"stationary_bike",width:1200,height:800},
  exercises:cycle.steps.map(s=>({exerciseId:s.exerciseId,phase:s.phase}))
});

test("cardio main block overrides preparatory shin and cooldown muscles without losing them",()=>{
  const focus=workoutFocus(cycle,technique);
  assert.equal(focus.primaryExerciseId,"stationary_bike");
  assert.equal(focus.focusCategory,"cardio");
  assert.equal(focus.focusLabel,"Кардио · общая выносливость");
  assert.deepEqual(focus.muscleGroups,["Квадрицепсы"]);
  assert.ok(focus.supportingMuscleGroups.includes("Передняя большеберцовая"));
  assert.ok(focus.supportingMuscleGroups.includes("Ягодичные"));
  assert.ok(focus.supportingMuscleGroups.some(m=>m.includes("Икронож")));
  for (const key of ["treadmill-return","rowing-posture","skip-landing"]) {
    assert.equal(workoutFocus(content.find(c=>c.id===`exp001-${key}`),technique).focusCategory,"cardio");
  }
  const ropes=content.find(c=>c.id==="exp001-ropes-core");
  assert.notEqual(workoutFocus(ropes,technique).focusCategory,"cardio","timed functional intervals are not automatically aerobic");
});

test("main-only filters and search, with a preserved deliberate exercise backlink",()=>{
  const card=mockedCycle();
  assert.equal(workoutFocusLabel(card),"Кардио · общая выносливость");
  assert.equal(catalogWorkout(card,library).focus,card.focusLabel);
  const find=(x)=>filterCatalog([card],{...defaultFilters(),...x},library);
  assert.deepEqual(find({query:"кардио общая выносливость",equipment:"cardio"}),[card]);
  assert.deepEqual(find({query:"подъём носков сидя"}),[]);
  assert.deepEqual(find({query:"передняя большеберцовая"}),[]);
  assert.deepEqual(find({query:"растяжка икроножных у стены"}),[]);
  assert.deepEqual(find({exerciseId:"seated_toe_raise"}),[card]);
  const row=catalogResults({catalog:[card],filters:defaultFilters(),saved:[],exerciseCards},library);
  assert.match(row,/Диана · Кардио · общая выносливость/);
  assert.doesNotMatch(row,/Передняя большеберцовая/);
  const detail=detailView({detailTab:"overview",catalog:[card],saved:[],exerciseCards},card,library);
  assert.match(detail,/Диана · Кардио · общая выносливость/);
  assert.match(detail,/Дополнительно:[^<]*Передняя большеберцовая/);
});

test("invalid phase or main designation fails instead of drifting to the first move",()=>{
  assert.throws(()=>workoutFocus({...cycle,focusExercise:"seated_toe_raise"},technique),/focus exercise must be in the main block/);
  assert.throws(()=>workoutFocus({...cycle,hero:"wall_calf_stretch"},technique),/cover must show an exercise from the main block/);
  const malformed=structuredClone(cycle);
  delete malformed.steps[0].phase;
  assert.throws(()=>workoutFocus(malformed,technique),/expected explicit phase/);
  assert.throws(()=>workoutFocus({...cycle,steps:[...cycle.steps].reverse()},technique),/expected explicit phase/);
});

test("all 220 baseline records audited without inventing legacy phases",()=>{
  assert.deepEqual(auditLegacyWorkoutFocus(legacy,technique),{reviewed:200,secondaryOnly:1});
  for (const card of content) {
    assert.ok(workoutFocus(card,technique).focusLabel,card.id);
  }
  const bad={...legacy[0],exercises:[{exerciseId:"stationary_bike"}]};
  assert.throws(()=>auditLegacyWorkoutFocus([bad],technique),/aerobic step without explicit phase/);
});

test("a reusable reviewed original or its exact derived thumbnail can be displayed, but not mismatched art",()=>{
  const art=technique.get("stationary_bike").illustration;
  const card={...mockedCycle(),batch:2,cover:{src:art.src,thumb:art.thumb,exerciseId:"stationary_bike",source:art.src,origin:"workout-cover-reuses-reviewed-technique"}};
  assert.equal(resolveWorkoutPhoto(exerciseCards,[],card)?.src,art.src);
  assert.equal(resolveWorkoutPhoto(exerciseCards,[],{...card,cover:{...card.cover,thumb:"/assets/exercise-expansion/002/treadmill_walk-thumb.webp"}}),null);
  assert.equal(resolveWorkoutPhoto(exerciseCards,[],{...card,trainerId:"ivan"}),null);
  const noThumb=exerciseCards.map(c=>c.id==="stationary_bike"?{...c,illustration:{...c.illustration,thumb:undefined}}:c);
  const row={...card,cover:{...card.cover,thumb:`/assets/workouts/${card.id}-thumb.webp`}};
  assert.equal(resolveWorkoutPhoto(noThumb,[],row)?.thumb,row.cover.thumb);
});
