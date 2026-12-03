import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exerciseList } from "../src/exercises.js";
import { catalogMatchesProfile, catalogWorkout, defaultFilters, filterCatalog, equipFilters, equipmentLabels, muscles } from "../public/catalog.js";
const {cards} = JSON.parse(readFileSync(new URL("../public/data/catalog-v2.json", import.meta.url)));
const {cards:expanded}=JSON.parse(readFileSync(new URL("../public/data/catalog-expansion-v1.json",import.meta.url)));
const library = new Map(exerciseList.map(x=>[x.id,x]));
const select = f => filterCatalog(cards,{...defaultFilters(),...f},library);
test("200 catalog records and approved review marker",()=>{
 assert.equal(select({}).length,200);
 assert.equal(select({trainer:"diana"}).length,100);
 assert.equal(select({trainer:"ivan"}).length,100);
 assert.deepEqual(cards.filter(x=>x.visualReview).map(x=>x.ordinal),[119]);
});
test("applies facets independently and combines with normalized search",()=>{
 for(const key of Object.keys(muscles)) assert.ok(select({muscle:key}).length>0,key);
 for(const key of Object.keys(equipFilters)) assert.ok(filterCatalog([...cards,...expanded],{...defaultFilters(),equipment:key},library).length>0,key);
 const filtered = select({trainer:"diana",difficulty:"beginner",equipment:"dumbbells",query:"гАнТеЛи"});
 assert.ok(filtered.length>0&&filtered.length<100);
 assert.ok(filtered.every(c=>c.trainerId==="diana"&&c.difficulty==="beginner"&&c.equipment.includes("dumbbells")));
 assert.equal(select({query:"оченьнесуществующая тренировка"}).length,0);
 assert.deepEqual(select({mode:"saved",saved:[cards[0].id]}).map(x=>x.id),[cards[0].id]);
 assert.ok(cards.every(c=>c.equipment.every(key=>equipmentLabels[key])));
});
test("converts all workout prescriptions without losing repetitions, time, rest or side",()=>{
 let times=0, unilateral=0;
 for(const card of cards) {
  const session=catalogWorkout(card,library);
  assert.equal(session.catalogId,card.id);
  assert.equal(session.exercises.length,card.exercises.length);
  session.exercises.forEach((e,i)=>{
    const source=card.exercises[i];
    assert.equal(e.id,source.exerciseId);
    assert.equal(e.sets,source.sets);
    assert.equal(e.rest,source.restSeconds);
    assert.deepEqual(e.repRange,{min:source.holdSecondsMin??source.repsMin,max:source.holdSecondsMax??source.repsMax});
    assert.equal(e.perSide,source.perSide);
    if(source.holdSecondsMin){times++;assert.equal(e.unit,"сек.");}
    if(source.perSide){unilateral++;assert.match(e.target,/на сторону/);}
  });
 }
 assert.ok(times>0&&unilateral>0);
});

test("the two reviewed cards record actual load mode and never infer it from unrelated kit",()=>{
  const gym = catalogWorkout(cards.find(c=>c.id==="diana-gym-abdominal-control"),library).exercises;
  const floor = catalogWorkout(cards.find(c=>c.id==="diana-core-posterior-chain"),library).exercises;
  assert.deepEqual(gym.map(({id,equipmentUsed,unit,loadMode})=>[id,equipmentUsed,unit,loadMode]), [
    ["pallof_press",["cable"],"кг","external"],["reverse_crunch",["bodyweight"],"повт.","bodyweight"],["hollow_hold",["bodyweight"],"сек.","none"]
  ]);
  assert.deepEqual(floor.map(({id,equipmentUsed,unit,loadMode})=>[id,equipmentUsed,unit,loadMode]), [
    ["glute_bridge",["bodyweight"],"повт.","bodyweight"],["dead_bug",["bodyweight"],"повт.","bodyweight"],["side_plank",["bodyweight"],"сек.","none"]
  ]);
  for (const c of cards) for (const e of catalogWorkout(c,library).exercises) assert.ok(e.equipmentUsed.length,`${c.id}: ${e.id}`);
});

test("preview filters equipment without inferring gear, preserves RPE and separates covers from technique",()=>{
 const bike=expanded.find(c=>c.id==="exp001-cycle-easy"), pilates=expanded.find(c=>c.id==="exp001-mat-pilates-center");
 const profile={equipment:["bodyweight"],trainingLocation:"home"};
 assert.equal(catalogMatchesProfile(bike,profile,library),false);
 assert.equal(catalogMatchesProfile(pilates,profile,library),true);
 assert.equal(catalogMatchesProfile(bike,{...profile,equipment:["chair","wall","upright_cycle"]},library),true);
 const result=filterCatalog(expanded,{...defaultFilters(),mode:"compatible",profile},library);
 assert.ok(result.length>0&&result.every(w=>w.equipment.length===0));
 assert.notEqual(pilates.cover.src,pilates.cover.source);
 assert.deepEqual(catalogWorkout(pilates,library).exercises.map(e=>e.rpeTarget),pilates.exercises.map(e=>e.rpeTarget));
});

test("catalog permits timed weighted carries without putting weight on other timed exercises", async () => {
  const {exerciseLoadFields}=await import("../public/engine/recommendation-copy.js");
  for (const id of ["suitcase_carry","farmer_walk"]) {
    assert.deepEqual(exerciseLoadFields(["dumbbells"],true,id),{equipmentUsed:["dumbbells"],unit:"сек.",loadMode:"external"});
  }
  assert.equal(exerciseLoadFields(["bodyweight"],true,"side_plank").loadMode,"none");
  assert.equal(exerciseLoadFields(["dumbbells"],true,"another_timed_exercise").loadMode,"none");
});
