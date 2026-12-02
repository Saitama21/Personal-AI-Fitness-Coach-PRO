import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {releaseCards} from "../src/exercise-release.js";
import {exercises,exerciseList} from "../src/exercises.js";
import {resolveExercisePhoto,findExerciseCards,exerciseFilters} from "../public/exercise-cards.js";
const root=new URL("../",import.meta.url);
const from=file=>JSON.parse(readFileSync(new URL(file,root)));
const {cards}=from("public/data/exercise-cards.json");
test("release import retains 80 legacy IDs, 200 workouts, and adds only fully reviewed cards",()=>{
 const imported=new Set(releaseCards.map(c=>c.id));
 assert.equal(cards.filter(c=>!imported.has(c.id)).length,80);
 assert.equal(from("public/data/catalog-v2.json").cards.length,200);
 assert.equal(cards.length,exerciseList.length);
 for(const row of cards.filter(c=>imported.has(c.id))){
   assert.equal(row.status,"ready",row.id);
   assert.equal(row.illustration.origin,"verified-catalog-expansion");
   assert.equal(resolveExercisePhoto(cards,[],row.id,row.trainerId)?.src,row.illustration.src,row.id);
   assert.match(row.illustration.thumb,/-thumb\.webp$/);
   assert.equal(resolveExercisePhoto(cards,[],row.id,row.trainerId==="ivan"?"diana":"ivan"),null,row.id);
   assert.ok(row.precautions.length&&row.sources.length&&row.measurement.length&&row.movementPattern&&row.prescription.sets.length);
 }
 const jump=findExerciseCards(cards,{...exerciseFilters(),query:"прыжки",equipment:"cardio"});
 assert.ok(jump.some(c=>c.id==="jump_rope_basic_bounce"));
});
test("the planner sees only explicit strength patterns, never substitutes mobility for pull",()=>{
 assert.equal(exercises.strict_pullup.movementPattern,"vertical_pull");
 assert.deepEqual(exercises.strict_pullup.requiredEquipmentOptions,[["pullup_bar"]]);
 assert.equal(exercises.inverted_row.movementPattern,"horizontal_pull");
 assert.equal(exercises.kettlebell_deadlift.movementPattern,"hip_hinge");
 assert.deepEqual(exercises.double_kettlebell_front_squat.requiredEquipmentOptions,[["double_kettlebell"]]);
 assert.equal(exercises.pike_pushup.movementPattern,"vertical_push");
 for(const id of ["cat_cow","doorway_pec_stretch","band_wall_slide","suspension_y_fly","indoor_rowerg"]){
   assert.equal(exercises[id].productionReady,false,id);
 }
 const rows=exerciseList.filter(e=>e.productionReady&&["horizontal_pull","vertical_pull"].includes(e.movementPattern));
 assert.ok(rows.every(e=>e.requiredEquipmentOptions.every(o=>o.some(x=>x!=="bodyweight"))));
});
