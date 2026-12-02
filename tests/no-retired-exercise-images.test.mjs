import { resolveWorkoutPhoto } from "../public/exercise-cards.js";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync,readFileSync,readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import {exerciseList} from "../src/exercises.js";
const root=new URL("../",import.meta.url);
const json=path=>JSON.parse(readFileSync(new URL(path,root)));
test("the installed build and canonical data cannot resolve any retired illustration",()=>{
 assert.equal(existsSync(new URL("public/assets/exercises/",root)),false);
 for(const name of ["catalog-v2","exercises-v2","exercise-cards"])assert.ok(!JSON.stringify(json("public/data/"+name+".json")).includes("/assets/exercises/"));
 const {cards}=json("public/data/exercise-cards.json");
 assert.deepEqual(exerciseList.map(e=>e.visual),cards.map(e=>e.illustration?.src || null));
 const expected=cards.filter(c=>c.illustration?.origin==="reviewed-generated-photo").map(c=>c.illustration.src.split("/").at(-1)).sort();
 const imageDir=new URL("public/assets/exercise-photos/",root);
 const files=readdirSync(imageDir).sort();
 assert.deepEqual(files,expected);
 const hashes=files.map(file=>createHash("sha256").update(readFileSync(new URL(file,imageDir))).digest("hex"));
 assert.equal(new Set(hashes).size,hashes.length);
});

test("all 200 workout cards have a distinct loadable named trainer image",()=>{
 const {cards}=json("public/data/exercise-cards.json");
 const {cards:workouts}=json("public/data/catalog-v2.json");
 const images=workouts.map(workout=>{
  const cover=resolveWorkoutPhoto(cards,workouts,workout);
  assert.ok(cover&&cover.trainerId===workout.trainerId,workout.id);
  assert.ok(existsSync(new URL("public"+cover.src,root)),cover.src);
  return cover.src;
 });
 assert.equal(new Set(images).size,200);
});
