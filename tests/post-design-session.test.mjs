import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {exerciseList} from "../src/exercises.js";
import {findExerciseAlternatives,isCompatibleReplacementUnit,canPerformExercise,setExerciseCatalog} from "../public/engine/plan-engine.js";
import {catalogWorkout} from "../public/catalog.js";
const cards=JSON.parse(readFileSync(new URL("../public/data/exercise-cards.json",import.meta.url))).cards;
const workouts=JSON.parse(readFileSync(new URL("../public/data/catalog-v2.json",import.meta.url))).cards;
const byId=new Map(exerciseList.map(e=>[e.id,e]));
const profile={equipment:["bodyweight"],level:"beginner"};
setExerciseCatalog(exerciseList);
const alt=equipment=>findExerciseAlternatives({exerciseId:"bodyweight_squat",profile:{...profile,equipment},limit:8});
test("same canonical Russian exercise name in public technique, planner and catalog session",()=>{
 for(const card of cards) {
   assert.equal(card.name,byId.get(card.id)?.name,card.id);
   assert.match(card.name,/[А-Яа-яЁё]/u,card.id);
 }
 for(const workout of workouts)for(const row of catalogWorkout(workout,byId).exercises)assert.equal(row.name,byId.get(row.id).name);
});
test("squat alternatives share bilateral squat pattern and require actual support or DB",()=>{
 const floor=alt(["bodyweight"]);
 assert.ok(!floor.some(x=>["chair_sit_to_stand","goblet_squat","leg_press","reverse_lunge"].includes(x.id)));
 assert.ok(alt(["bodyweight","chair"]).some(x=>x.id==="chair_sit_to_stand"));
 assert.ok(alt(["bodyweight","dumbbells"]).some(x=>x.id==="goblet_squat"));
 for(const option of [...floor,...alt(["bodyweight","machine","dumbbells","chair","kettlebell"])]) {
   assert.equal(byId.get(option.id).movementPattern,"squat");
   assert.ok(canPerformExercise(byId.get(option.id),{...profile,equipment:["bodyweight","machine","dumbbells","chair","kettlebell"]}));
 }
 assert.equal(isCompatibleReplacementUnit("повт.","кг"),true);
 assert.equal(isCompatibleReplacementUnit("кг","сек."),false);
});
