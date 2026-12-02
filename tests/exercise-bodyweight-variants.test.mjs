import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolveExercisePhoto, resolveWorkoutPhoto } from "../public/exercise-cards.js";
const read = name=>JSON.parse(readFileSync(new URL("../public/data/"+name+".json",import.meta.url)));
const {cards}=read("exercise-cards");
const {cards:workouts}=read("catalog-v2");

test("bodyweight reverse lunge and static split squat explicitly select reviewed weight-free photos",()=>{
 for(const id of ["reverse_lunge","split_squat"]){
  const card=cards.find(c=>c.id===id), variant=card.illustrationVariants.bodyweight;
  assert.match(variant.src,new RegExp(id+"-bodyweight-bottom-full\\.webp$"));
  assert.equal(variant.trainerId,"diana");
  assert.equal(variant.phase,"bottom");
  assert.equal(variant.additionalPhotos.length,1);
  assert.equal(variant.additionalPhotos[0].phase,"start");
  assert.notEqual(variant.src,card.illustration.src);
  const archive=workouts.find(w=>w.id===card.illustration.sourceWorkoutId);
  assert.equal(resolveWorkoutPhoto(cards,workouts,archive).src,card.illustration.src);
  assert.equal(resolveExercisePhoto(cards,workouts,id,"diana",archive).src,card.illustration.src);
  assert.equal(resolveExercisePhoto(cards,workouts,id,"diana",archive,"bodyweight").src,variant.src);
  assert.equal(resolveExercisePhoto(cards,workouts,id,null,null,{loadMode:"bodyweight"}).src,variant.src);
  assert.equal(resolveExercisePhoto(cards,workouts,id,"ivan",null,"bodyweight"),null);
  for(const url of [variant.src,variant.thumb,...variant.additionalPhotos.flatMap(f=>[f.src,f.thumb])])
   assert.equal(readFileSync(new URL("../public"+url,import.meta.url)).subarray(8,12).toString(),"WEBP");
 }
 assert.doesNotMatch(cards.find(c=>c.id==="reverse_lunge").illustrationVariants.bodyweight.alt,/гантел/);
});
