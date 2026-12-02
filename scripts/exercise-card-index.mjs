import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { exerciseList } from "../src/exercises.js";
import { exerciseMuscles as muscleLabels, exerciseEquipment as equipmentLabels, equipmentFacets, exerciseLevels, phases, coaches } from "../public/exercise-cards.js";

import { releaseCards, releaseEngineExercise, trainingEquip } from "../src/exercise-release.js";

const read = path=>readFileSync(new URL("../"+path,import.meta.url));
const json = path=>JSON.parse(read(path));
function tab(name, size){
 const lines=read("content/exercise-"+name+".tsv").toString().trim().split("\n").map(l=>l.split("\t"));
 for(const line of lines)assert.ok(line.length===size&&line.every(s=>s.trim()),name+": "+line[0]);
 const map=new Map(lines.map(([id,...row])=>[id,row]));
 assert.equal(map.size,lines.length,"Duplicate ID: "+name);
 const expected=new Set(exerciseList.map(x=>x.id));
 for(const id of map.keys())assert.ok(expected.has(id),id);
 return map;
}
const copy=tab("copy",4), steps=tab("steps",2), media=tab("media",4), newMedia=tab("photos",5);
const visualVariants=json("content/exercise-visual-variants.json");
const visualVariantHashes=new Set();
function variantPicture(asset,id,variant){
 const expected=new RegExp("^/assets/exercise-expansion/release-pulls/"+id+"-"+variant+"-(?:start|bottom|end)-(?:full|thumb)\\.webp$");
 for(const [ref,w,h] of [[asset.full,1200,800],[asset.thumb,360,240]]){
   assert.match(ref.path,expected,id);
   const bytes=read("public"+ref.path);
   assert.equal(bytes.subarray(0,4).toString(),"RIFF",id);
   assert.equal(bytes.subarray(8,12).toString(),"WEBP",id);
   assert.equal(bytes.length,ref.bytes,id);
   assert.deepEqual([ref.width,ref.height],[w,h],id);
   const format=bytes.subarray(12,16).toString();
   const size=format==="VP8 "?[bytes.readUInt16LE(26)&0x3fff,bytes.readUInt16LE(28)&0x3fff]:format==="VP8X"?[bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1]:null;
   assert.deepEqual(size,[w,h],id+" actual WebP dimensions");
   assert.equal(createHash("sha256").update(bytes).digest("hex"),ref.sha256,id);
   assert.ok(!visualVariantHashes.has(ref.sha256),id);
   visualVariantHashes.add(ref.sha256);
 }
 assert.ok(asset.alt?.trim()&&phases[asset.phase],id);
 return {src:asset.full.path,thumb:asset.thumb.path,alt:asset.alt,phase:asset.phase,width:asset.full.width,height:asset.full.height};
}
function variantsFor(exercise){
 const variant=visualVariants.bodyweight[exercise.id];
 if(!variant)return {};
 assert.ok(exercise.requiredEquipmentOptions.some(option=>option.length===1&&option[0]==="bodyweight"),exercise.id);
 assert.ok(coaches[variant.trainerId]&&variant.review?.status==="pass"&&variant.review?.note&&variant.sources.length,exercise.id);
 assert.ok(variant.sources.every(source=>source.startsWith("https://")),exercise.id);
 return {illustrationVariants:{bodyweight:{
   ...variantPicture(variant,exercise.id,"bodyweight"),
   trainerId:variant.trainerId,origin:"reviewed-bodyweight-variant",
   additionalPhotos:variant.additionalPhotos.map(asset=>variantPicture(asset,exercise.id,"bodyweight"))
 }}};
}
const manifest=json("public/data/workouts/manifest.json");
const artSources=json("public/data/catalog-v2.json").cards;
const allowed = {legs:/квадриц|бицепс бедра|задняя поверхность бедра|икроножн|камбаловидн|приводящ|сгибатели бедра/i, glutes:/ягодич/i, shoulders:/дельт|плечевой пояс/i, chest:/грудн/i, back:/ромбовид|широчай|трапец|спин/i, arms:/бицепс|трицепс|предплеч/i, core:/кор|живот|таз/i};
function muscle(name){
 const group=Object.keys(allowed).find(id=>allowed[id].test(name));
 assert.ok(group && muscleLabels[group],name);
 return {group,name};
}
const editorial = {
 dumbbell_curl:["Бицепсы","Предплечья"], dumbbell_row:["Широчайшие","Ромбовидные","Задние дельты","Бицепсы"],
 hammer_curl:["Сгибатели локтя (плечевая и плечелучевая, бицепс)","Предплечья"],
 side_plank:["Косые мышцы живота","Средняя ягодичная","Плечевой пояс"], bird_dog:["Мышцы кора","Ягодичные","Разгибатели спины"],
 reverse_crunch:["Прямая мышца живота","Косые мышцы живота"], crunch:["Прямая мышца живота","Косые мышцы живота"],
 russian_twist:["Косые мышцы живота","Поперечная мышца живота"], mountain_climber:["Мышцы кора","Сгибатели бедра","Плечевой пояс"],
 hanging_knee_raise:["Прямая мышца живота","Сгибатели бедра"], hollow_hold:["Прямая мышца живота","Поперечная мышца живота","Сгибатели бедра"],
 heel_taps:["Косые мышцы живота","Прямая мышца живота"], plank_shoulder_tap:["Мышцы кора","Плечевой пояс"],
 suitcase_carry:["Косые мышцы живота","Разгибатели спины","Предплечья"], bicycle_crunch:["Косые мышцы живота","Прямая мышца живота","Сгибатели бедра"],
 pushup:["Грудные","Трицепсы","Передние дельты"], floor_press:["Грудные","Трицепсы","Передние дельты"],
 machine_chest_press:["Грудные","Трицепсы","Передние дельты"], pallof_press:["Косые мышцы живота","Глубокие мышцы живота"],
 incline_y_raise:["Нижние трапеции","Задние дельты"], front_raise:["Передние дельты","Верх грудных"],
 wide_grip_seated_row:["Ромбовидные","Средние трапеции","Задние дельты","Бицепсы"],
 cable_chest_press:["Грудные","Трицепсы","Мышцы кора"], standing_dumbbell_press:["Передние дельты","Трицепсы","Мышцы кора"],
 single_arm_dumbbell_press:["Передние дельты","Средние дельты","Трицепсы","Мышцы кора"],
 close_grip_pushup:["Трицепсы","Грудные","Передние дельты"],
};
const gear = {
 incline_pushup:[["support"]], decline_pushup:[["support"]], step_up:[["step"],["step","dumbbells"]],
 hip_thrust:[["bench","dumbbells"],["bench","barbell"]], shoulder_press:[["bench","dumbbells"]],
 dumbbell_row:[["bench","dumbbells"]], triceps_kickback:[["support","dumbbells"]],
 lat_pulldown:[["lat_machine"]], neutral_pulldown:[["lat_machine","neutral_handle"]],
 underhand_pulldown:[["lat_machine"]], face_pull:[["cable","rope"]], wide_grip_seated_row:[["cable","wide_handle"]],
 inverted_row:[["fixed_bar"]], back_extension:[["back_extension_bench"]], leg_abduction:[["hip_abduction_machine"]],
 machine_chest_press:[["chest_press_machine"]], machine_shoulder_press:[["shoulder_press_machine"]],
 machine_row:[["chest_supported_row_machine"]], pec_deck:[["pec_deck_machine"]], reverse_pec_deck:[["reverse_pec_deck_machine"]],
 leg_press:[["leg_press_machine"]], seated_leg_curl:[["seated_leg_curl_machine"]],
};
for (const id of ["incline_rear_delt_raise","incline_y_raise","incline_dumbbell_press","chest_supported_row"])gear[id]=[["dumbbells","incline_bench"]];
for (const id of ["dumbbell_bench_press","dumbbell_fly","dumbbell_pullover"])gear[id]=[["dumbbells","flat_bench"]];
gear.barbell_bench_press=[["barbell","flat_bench","rack"]];
gear.incline_barbell_press=[["barbell","incline_bench","rack"]];
const facet = id => id==="lat_machine"?["machine","cable"]:id.endsWith("_machine")?["machine"]:
  /bench|step|support|rack/.test(id)?["bench"]:["fixed_bar","pullup_bar"].includes(id)?["bar"]:
  /handle|rope/.test(id)?["cable"]:[id];
const notes={dead_bug:"Старая схема показывает движение, но тренер не подтверждён; не выдаём за утверждённую обложку.",
 arnold_press:"Единственный кандидат №119 ожидает отдельной визуальной приёмки."};
const readyImages=new Set();
const normalized=new Set();
const releaseIds=new Set(releaseCards.map(c=>c.id));
const out=exerciseList.filter(e=>!releaseIds.has(e.id)).map(e=>{
 const [name,description,rawErrors]=copy.get(e.id) || [];
 assert.ok(name && description && description.length>=50 && rawErrors,e.id);
 const pair=name.replaceAll("ё","е").toLowerCase();
 assert.ok(!normalized.has(pair),"Duplicate title: "+name);normalized.add(pair);
 const technique=steps.has(e.id)?steps.get(e.id)[0].split("|"):[...e.cues];
 if(e.id==="plank")technique[4]="Дыши спокойно, затем опусти колени на пол до потери прямой линии.";
 assert.ok(technique.length>=3&&technique.length<=6&&technique.every(s=>s.length>=12),e.id);
 const mistakes=rawErrors.split("|").map(row=>{
   const [mistake,fix,...extra]=row.split(" → ");
   assert.ok(mistake&&fix&&fix.length>=15&&extra.length===0,e.id);
   return {mistake,fix};
 });
 assert.ok(mistakes.length>=1&&mistakes.length<=3,e.id);
 const [first,...other]=editorial[e.id]||[e.primaryMuscle,...e.secondaryMuscles];
 const primaryMuscle=muscle(first);
 const secondaryMuscles=[...new Set(other)].filter(x=>x!==first).map(muscle);
 assert.ok(secondaryMuscles.length>0,e.id);
 const equipmentOptions=gear[e.id]||e.requiredEquipmentOptions.map(option=>option.map(id=>id==="bodyweight"?"none":id));
 assert.ok(equipmentOptions.length&&equipmentOptions.every(g=>g.length&&g.every(id=>equipmentLabels[id])&&(!g.includes("none")||g.length===1)),e.id);
 const facets=[...new Set(equipmentOptions.flatMap(g=>g.flatMap(facet)))];
 assert.ok(facets.every(id=>equipmentFacets[id]),e.id);
 assert.ok(exerciseLevels[e.difficulty],e.id);
 let illustration=null, trainerId=null;
 if(newMedia.has(e.id)){
   const [coach,phase,alt,wanted]=newMedia.get(e.id);
   assert.ok(!media.has(e.id),"two canonical images "+e.id);
   assert.ok(coaches[coach]&&phases[phase]&&alt.startsWith(coaches[coach])&&alt.length<=125,e.id);
   const src="/assets/exercise-photos/"+e.id+".webp";
   const blob=read("public"+src);
   assert.equal(blob.subarray(8,12).toString(),"WEBP",e.id);
   assert.equal(createHash("sha256").update(blob).digest("hex"),wanted,e.id);
   readyImages.add(src);
   trainerId=coach;
   illustration={src,alt,phase,sourceWorkoutId:null,sourceOrdinal:null,origin:"reviewed-generated-photo"};
 } else if(media.has(e.id)){
   const [ordinal,phase,alt]=media.get(e.id);
   const row=artSources[Number(ordinal)-1];
   assert.ok(row && row.ordinal===Number(ordinal)&&!row.visualReview&&row.cover.exerciseId===e.id,e.id);
   assert.ok(phases[phase]&&coaches[row.trainerId]&&alt.startsWith(coaches[row.trainerId])&&alt.length<=125,e.id);
   const src=row.cover.src;
   assert.ok(!readyImages.has(src)&&/^\/assets\/workout(?:s|-pilots)\/[a-z0-9-]+\.webp$/.test(src),e.id);
   readyImages.add(src);
   const blob=read("public"+src), hash=createHash("sha256").update(blob).digest("hex");
   assert.equal(hash,manifest.cards[Number(ordinal)-1].coverSha256,e.id);
   assert.equal(blob.subarray(8,12).toString(),"WEBP");
   trainerId=row.trainerId;
   illustration={src,alt,phase,sourceWorkoutId:row.id,sourceOrdinal:row.ordinal};
 }
 return {id:e.id,name,legacyName:e.legacyName??e.name,description,technique,mistakes,primaryMuscle,secondaryMuscles,equipmentOptions, ...variantsFor(e),
   equipmentFacets:facets,difficulty:e.difficulty,trainerId,illustration,status:illustration?"ready":"needs-image",
   review:illustration?null:notes[e.id]||"Нет подтверждённой обложки именно этого движения и тренера."};
});
assert.equal(copy.size,out.length);
assert.ok(Object.keys(visualVariants.bodyweight).every(id=>out.some(c=>c.id===id&&c.illustrationVariants?.bodyweight)), "Invalid bodyweight variant ID");
assert.equal(media.size+newMedia.size,readyImages.size);
const importedImageHashes=new Set([...readyImages].map(path=>createHash("sha256").update(read("public"+path)).digest("hex")));
for(const sha of visualVariantHashes){ assert.ok(!importedImageHashes.has(sha),"duplicate bodyweight image SHA"); importedImageHashes.add(sha); }
for(const row of artSources)importedImageHashes.add(createHash("sha256").update(read("public"+row.cover.src)).digest("hex"));
const newMuscleLabels=new Map([["Тонкая мышца","legs"],["Малая круглая мышца","shoulders"],["Разгибатели пальцев","arms"],["Сгибатели пальцев","arms"],["Мышцы хвата","arms"],["Мышца, поднимающая лопатку","back"],["Грудино-ключично-сосцевидная мышца","back"],["Квадратная мышца поясницы","core"]]);
const releaseMuscle=name=>{
  if(newMuscleLabels.has(name))return {name,group:newMuscleLabels.get(name)};
  const match=[
    ["core",/корпус|живот|диафрагм|\bcore\b/i],
    ["shoulders",/плечев.*пояс|часть плеча|мышцы плеч|дельт|ротатор.*плеч|надостн|подостн/i],
    ["back",/грудного отдела/i],["chest",/грудн/i],["glutes",/ягодич/i],
    ["legs",/квадриц|бицепс бедра|задн.*бедра|икр|камбал|приводящ|сгибател.*бедра|малоберц|бедр|голен|стоп|большеберц|пояснич/i],
    ["back",/позвоноч|лопат|ше[ияй]|широчай|ромбовид|трапец|спин|зубчат/i],
    ["arms",/бицепс|трицепс|предплеч|запяст|кист|локт|пронатор/i],
    ["core",/таз|кор/i]
  ].find(([,pattern])=>pattern.test(name));
  assert.ok(match,name);
  return {name,group:match[0]};
};
function releaseFacet(id){
 const gearGroups={
   bodyweight:"none", wall:"bench", rack:"bench", chair:"bench", stable_support:"bench", doorframe:"bench", mini_band:"band",
   band_anchor:"band", band_high_anchor:"band", pullup_bar:"bar", double_kettlebell:"kettlebell",
   upright_cycle:"cardio", treadmill:"cardio", rowing_ergometer:"cardio", jump_rope:"cardio",
   parallel_bars:"bars", overhead_anchor:"suspension", suspension_trainer:"suspension", safety_collars:"barbell",
   stability_ball:"functional", foam_roller:"functional", mat:"bench", step:"bench", battle_rope:"functional", low_anchor:"functional", slam_ball:"functional", impact_safe_floor:"functional"
 };
 return id.endsWith("_machine")?"machine":gearGroups[id]||id;
}
const importedIds=new Set(exerciseList.map(e=>e.id));
const movementSignatures=new Set();
const phasesByName={setup:"start",end:"end",hold:"hold",intermediate:"mid"};
for(const card of releaseCards){
 const photo=card.photo;
 assert.equal(card.status,"ready",card.id);
 assert.ok(photo?.visualCheck==="pass"&&coaches[photo.trainer],card.id);
 assert.ok(card.movementSignature&&!movementSignatures.has(card.movementSignature),card.id);
 movementSignatures.add(card.movementSignature);
 assert.ok(card.technique.length>=3&&card.mistakes.length&&card.precautions.length&&card.sources.length&&card.sources.every(s=>s.url.startsWith("https://")),card.id);
 const key=card.nameRu.toLowerCase().replaceAll("ё","е");
 assert.ok(!normalized.has(key),card.id);normalized.add(key);
 assert.ok(card.alternatives.every(x=>importedIds.has(x)&&x!==card.id),card.id);
 const photoRecord=phase=>{
   assert.ok(phase.alt&&phasesByName[phase.phase],card.id);
   for(const [size,w,h] of [["full",1200,800],["thumb",360,240]]){
     const v=phase[size];
     assert.match(v.path,/^\/assets\/exercise-expansion\/(?:\d{3}|release-pulls)\/[a-z0-9_-]+\.webp$/);
     const bytes=read("public"+v.path);
     assert.equal(bytes.subarray(8,12).toString(),"WEBP",card.id);
     assert.equal(bytes.length,v.bytes,card.id);
     assert.deepEqual([v.width,v.height],[w,h],card.id);
     assert.equal(createHash("sha256").update(bytes).digest("hex"),v.sha256,card.id);
     assert.ok(!importedImageHashes.has(v.sha256),card.id);
     importedImageHashes.add(v.sha256);
   }
   return {src:phase.full.path,thumb:phase.thumb.path,alt:phase.alt,phase:phasesByName[phase.phase],width:phase.full.width,height:phase.full.height};
 };
 const primaryMuscle=releaseMuscle(card.muscles.primary[0]);
 const secondaryMuscles=[...new Set([...card.muscles.primary.slice(1),...card.muscles.secondary])].filter(m=>m!==primaryMuscle.name).map(releaseMuscle);
 const gear=trainingEquip(card);
 const equipmentOptions=[gear.map(g=>g==="bodyweight"?"none":g)];
 const equipmentFacets=[...new Set(gear.map(releaseFacet))];
 assert.ok(equipmentOptions[0].every(id=>equipmentLabels[id])&&equipmentFacets.every(id=>facetsKnown(id)),card.id+" unknown equipment "+gear);
 out.push({id:card.id,name:card.nameRu,legacyName:card.nameRu,nameEn:card.nameEn,
  description:card.startingPosition,technique:card.technique,mistakes:card.mistakes.map(m=>({mistake:m.error,fix:m.fix})),
  primaryMuscle,secondaryMuscles,equipmentOptions,equipmentFacets,difficulty:card.difficulty,trainerId:photo.trainer,
  illustration:{...photoRecord(photo),origin:"verified-catalog-expansion"},additionalPhotos:photo.additional.map(photoRecord),
  status:"ready",review:null,category:card.category,movementPattern:releaseEngineExercise(card).movementPattern,
  ...(card.integration?{perSide:card.integration.perSide,...(card.measurement.includes("time")?{timeMeaning:card.integration.kind}:{})}:{}),
  precautions:card.precautions,prescription:card.prescription,measurement:card.measurement,alternatives:card.alternatives,
  alternativeLabels:card.alternatives.map(id=>exerciseList.find(e=>e.id===id).name),
  breathing:card.breathing,progressions:card.progressions,regressions:card.regressions,sources:card.sources,
  primaryMuscles:card.muscles.primary.map(releaseMuscle),supportingMuscles:card.muscles.secondary.map(releaseMuscle)});
}
function facetsKnown(id){return equipmentFacets[id];}
assert.equal(new Set(out.map(c=>c.id)).size,out.length);
const output=new URL("../public/data/exercise-cards.json",import.meta.url);
const encoded=JSON.stringify({schemaVersion:1,cards:out})+"\n";
if(process.argv.includes("--check"))assert.equal(readFileSync(output,"utf8"),encoded,"Regenerate with npm run build");
else writeFileSync(output,encoded);
console.log(`PASS exercise cards: ${out.length} text records, ${out.filter(c=>c.illustration).length} matching reviewed WebPs, ${out.filter(c=>!c.illustration).length} image review entries.`);
