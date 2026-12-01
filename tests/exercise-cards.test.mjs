import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {exerciseList} from "../src/exercises.js";
import {exerciseFilters,findExerciseCards} from "../public/exercise-cards.js";
import {filterCatalog,defaultFilters} from "../public/catalog.js";
const {cards}=JSON.parse(readFileSync(new URL("../public/data/exercise-cards.json",import.meta.url)));
const {cards:workouts}=JSON.parse(readFileSync(new URL("../public/data/catalog-v2.json",import.meta.url)));
const byId=new Map(exerciseList.map(e=>[e.id,e]));
const select = f=>findExerciseCards(cards,{...exerciseFilters(),...f});
test("keeps existing exercise IDs and leaves prescriptions and older fields outside the editorial schema",()=>{
 assert.deepEqual(cards.map(c=>c.id),exerciseList.map(e=>e.id));
 for(const c of cards) {
  assert.equal(c.legacyName,byId.get(c.id).name);
  for(const k of ["sets","reps","rest","weight","repRange","rpeTarget"])assert.ok(!(k in c),c.id+" "+k);
  assert.equal(Boolean(c.illustration),c.status==="ready");
  assert.equal(Boolean(c.trainerId),Boolean(c.illustration));
  assert.equal(Boolean(c.review),!c.illustration);
 }
 assert.equal(cards.filter(c=>c.status==="ready").length,48);
 assert.equal(cards.find(c=>c.id==="arnold_press").illustration,null);
 assert.equal(cards.find(c=>c.id==="dead_bug").illustration,null);
});
test("combines equipment, muscle, level, trainer and Russian search without false positives",()=>{
 assert.deepEqual(select({query:"мертвый жук"}).map(c=>c.id),["dead_bug"]);
 assert.deepEqual(select({query:"Dead bug"}).map(c=>c.id),["dead_bug"]);
 const none=select({equipment:"none",difficulty:"beginner",trainer:"diana"});
 assert.ok(none.length>0);
 assert.ok(none.every(c=>c.trainerId==="diana"&&c.equipmentOptions.some(op=>op.length===1&&op[0]==="none")));
 assert.ok(!select({equipment:"none"}).some(c=>["incline_pushup","decline_pushup","step_up","inverted_row"].includes(c.id)));
 assert.ok(select({equipment:"machine",muscle:"back"}).some(c=>c.id==="lat_pulldown"));
 assert.deepEqual(select({query:"нет такой карточки xyz"}),[]);
});
test("links exact exercise IDs to real workouts, not their title or cover",()=>{
 const rows=filterCatalog(workouts,{...defaultFilters(),exerciseId:"dead_bug"},byId);
 assert.ok(rows.length>0&&rows.length<200);
 assert.equal(rows.length,workouts.filter(c=>c.exercises.some(e=>e.exerciseId==="dead_bug")).length);
 assert.ok(rows.every(c=>c.exercises.some(e=>e.exerciseId==="dead_bug")));
});
