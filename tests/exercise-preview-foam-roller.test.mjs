import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {catalogMatchesProfile,catalogWorkout,defaultFilters,filterCatalog} from "../public/catalog.js";
import {exerciseEquipment,exerciseFilters,findExerciseCards} from "../public/exercise-cards.js";
import {checkedProfileEdit,equipmentNames} from "../public/profile-edit.js";
import {recordedLoadKind} from "../public/engine/recommendation-copy.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
const json=p=>JSON.parse(read(p));
const authored=json("src/exercise-release-data/preview-batch-004.json").cards;
const library=new Map(json("public/data/exercises-v2.json").exercises.map(e=>[e.id,e]));
const technique=json("public/data/exercise-cards.json").cards;
test("reviewed foam rolling preserves source frames and records dynamic seconds per side",()=>{
 assert.equal(authored.length,2);
 const hashes=new Set();
 for(const x of authored){
  const e=library.get(x.id), t=technique.find(c=>c.id===x.id);
  assert.deepEqual(e.requiredEquipmentOptions,[["foam_roller"]]);
  assert.equal(e.productionReady,false);
  assert.equal(e.perSide,true);
  assert.equal(e.timeMeaning,"duration");
  assert.equal(t.status,"ready");
  assert.equal(t.illustration.src,x.photo.full.path);
  assert.equal(t.perSide,true);
  assert.deepEqual(t.equipmentFacets,["functional"]);
  assert.equal(recordedLoadKind({exerciseId:x.id,unit:"сек.",equipmentUsed:["foam_roller"]}),"duration");
  for(const phase of [x.photo,...x.photo.additional])for(const file of [phase.full,phase.thumb]){
   const bytes=read("public"+file.path);
   assert.equal(bytes.length,file.bytes);
   assert.equal(createHash("sha256").update(bytes).digest("hex"),file.sha256);
   assert.ok(!hashes.has(file.sha256));hashes.add(file.sha256);
  }
 }
 assert.equal(hashes.size,6);
 const q=findExerciseCards(technique,{...exerciseFilters(),query:"массажный ролик",equipment:"functional"});
 assert.deepEqual(q.map(x=>x.id).sort(),authored.map(x=>x.id).sort());
});
test("profile and filters require real foam roller inventory",()=>{
 const fields={name:"Тест",sex:"unspecified",age:30,height:180,weight:76,daysPerWeek:3,duration:30,
  trainingDays:[1,3,5],trainingLocation:"home",level:"beginner",goal:"wellness",focus:"balanced"};
 const previous={equipment:["bodyweight"],trainerId:"diana"};
 const profile=checkedProfileEdit(previous,{...fields,equipment:["foam_roller"]});
 const absent=checkedProfileEdit(profile,{...fields,equipment:[]});
 assert.equal(equipmentNames.foam_roller,exerciseEquipment.foam_roller);
 assert.deepEqual(profile.equipment,["bodyweight","foam_roller"]);
 assert.deepEqual(absent.equipment,["bodyweight"]);
 assert.equal(profile.trainerId,"diana");
 const card={id:"foam-roller-test",batch:7,location:"home-basic",equipment:["foam_roller"],
  muscleGroups:["Икры"],title:"Ролик",durationMinutes:10,exercises:[{exerciseId:"foam_roll_single_calf",phase:"main",equipmentUsed:["foam_roller"],sets:1,holdSecondsMin:20,holdSecondsMax:25,restSeconds:25,perSide:true}]};
 assert.equal(catalogMatchesProfile(card,profile,library),true);
 assert.equal(catalogMatchesProfile(card,absent,library),false);
 assert.equal(filterCatalog([card],{...defaultFilters(),equipment:"foam_roller"},library).length,1);
 assert.equal(filterCatalog([card],{...defaultFilters(),equipment:"bodyweight"},library).length,0);
 const [set]=catalogWorkout(card,library).exercises;
 assert.equal(set.target,"20–25 сек. на сторону");
 assert.equal(set.loadMode,"none");
 assert.equal(recordedLoadKind(set),"duration");
});
