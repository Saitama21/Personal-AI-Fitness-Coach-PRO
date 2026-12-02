import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {releaseEngineExercise} from "../src/exercise-release.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
const json=p=>JSON.parse(read(p));
const authored=json("src/exercise-release-data/preview-batch-003.json").cards;
const library=json("public/data/exercises-v2.json").exercises;
const technique=json("public/data/exercise-cards.json").cards;
test("seven mobility additions retain original illustrations, units, sides and equipment",()=>{
 assert.equal(authored.length,7);
 const seen=new Set();
 for(const c of authored){
  const e=library.find(x=>x.id===c.id), t=technique.find(x=>x.id===c.id);
  assert.deepEqual(e,releaseEngineExercise(c));
  assert.equal(e.productionReady,false);
  assert.equal(e.perSide,c.integration.perSide);
  assert.equal(t.perSide,e.perSide);
  assert.equal(t.status,"ready");
  assert.equal(t.illustration.src,c.photo.full.path);
  assert.equal(e.unit,c.integration.kind==="hold"?"сек.":"повт.");
  for(const phase of [c.photo,...c.photo.additional])for(const file of [phase.full,phase.thumb]){
   const bytes=read("public"+file.path);
   assert.equal(bytes.length,file.bytes);
   assert.equal(createHash("sha256").update(bytes).digest("hex"),file.sha256);
   assert.ok(!seen.has(file.sha256));seen.add(file.sha256);
  }
 }
 assert.equal(seen.size,16);
 assert.deepEqual(library.find(e=>e.id==="seated_neck_rotation").requiredEquipmentOptions,[["chair"]]);
 assert.deepEqual(library.find(e=>e.id==="seated_unloaded_heel_raise").requiredEquipmentOptions,[["bench"]]);
 assert.equal(library.find(e=>e.id==="yoga_low_cobra").timeMeaning,"hold");
 for(const id of ["foam_roll_single_calf","foam_roll_adductors"])assert.ok(!library.some(e=>e.id===id));
});
