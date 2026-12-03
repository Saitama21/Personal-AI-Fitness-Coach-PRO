import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {releaseEngineExercise} from "../src/exercise-release.js";
import {exerciseLoadFields, recordedLoadKind} from "../public/engine/recommendation-copy.js";
import {equipmentNames} from "../public/profile-edit.js";

const read=path=>readFileSync(new URL(path,import.meta.url));
const batch=JSON.parse(read("../src/exercise-release-data/preview-batch-002.json")).cards;
const records=JSON.parse(read("../public/data/exercises-v2.json")).exercises;
const cards=JSON.parse(read("../public/data/exercise-cards.json")).cards;
const byId=id=>batch.find(x=>x.id===id);
const readyCard=id=>cards.find(x=>x.id===id);

test("preview batch 002 publishes only unique ready exercises with byte-verified source frames", ()=>{
 assert.equal(batch.length,24);
 assert.equal(new Set(batch.map(x=>x.movementSignature)).size,batch.length);
 assert.equal(new Set(records.map(x=>x.id)).size,records.length);
 assert.equal(new Set(cards.map(x=>x.id)).size,cards.length);
 const photos=[];
 for(const c of batch){
  const e=records.find(r=>r.id===c.id);
  const published=readyCard(c.id);
  assert.deepEqual(e,releaseEngineExercise(c));
  assert.equal(e.productionReady,false,"Technique data is not an automatic planner substitution");
  assert.equal(published.status,"ready");
  assert.equal(published.name,e.name);
  assert.deepEqual(published.alternatives,[]);
  assert.equal(published.illustration.src,c.photo.full.path);
  assert.equal(published.perSide,e.perSide);
  assert.equal(published.additionalPhotos.length,c.photo.additional.length);
  for(const phase of [c.photo,...c.photo.additional]){
   for(const kind of ["full","thumb"]){
    const f=phase[kind];
    const file=read("../public"+f.path);
    assert.equal(file.length,f.bytes);
    assert.equal(file.subarray(8,12).toString(),"WEBP");
    assert.equal(createHash("sha256").update(file).digest("hex"),f.sha256);
    photos.push(f.sha256);
   }
  }
 }
 assert.equal(new Set(photos).size,58);
 assert.equal(photos.length,58);
});

test("the authored variation decides equipment, timer and per-side semantics", ()=>{
 for(const c of batch){
  const e=releaseEngineExercise(c);
  const gear=c.integration.equipment;
  const {kind,perSide}=c.integration;
  assert.deepEqual(e.requiredEquipmentOptions,[gear]);
  assert.ok(gear.every(k=>Object.hasOwn(equipmentNames,k)));
  const timed=["hold","duration"].includes(kind);
  const load=exerciseLoadFields(gear,timed);
  assert.equal(load.unit,e.unit,c.id);
  assert.equal(recordedLoadKind({id:c.id,...load}),({reps:"bodyweight",weight:"weight",hold:"time",duration:"duration"})[kind],c.id);
  assert.equal(e.laterality,perSide?"unilateral":"bilateral",c.id);
 }
 assert.deepEqual(byId("stability_ball_wall_squat").integration.equipment,["stability_ball","wall"]);
 assert.deepEqual(byId("swiss_ball_hamstring_curl").integration.equipment,["stability_ball","mat"]);
 assert.deepEqual(byId("supported_standing_straight_leg_hip_extension").integration.equipment,["chair"]);
 assert.equal(byId("supine_figure_four_glute_stretch").integration.perSide,true);
 assert.equal(byId("standing_knee_raise_cross_tap").integration.perSide,false);
});
