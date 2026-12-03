import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { exerciseEquipment, phases } from "../public/exercise-cards.js";
import { catalogWorkout } from "../public/catalog.js";
import { recordedLoadKind } from "../public/engine/recommendation-copy.js";
import { auditLegacyWorkoutFocus, workoutFocus } from "./workout-catalog-focus.mjs";
const read = p => readFileSync(new URL("../"+p, import.meta.url));
const json = p => JSON.parse(read(p));
const src = new URL("../content/workout-catalog/", import.meta.url);
const base = json("public/data/catalog-v2.json").cards;
const technique = new Map(json("public/data/exercise-cards.json").cards.map(x=>[x.id,x]));
const library = new Map(json("public/data/exercises-v2.json").exercises.map(x=>[x.id,x]));
const exerciseSet = x => x.exercises.map(e=>e.exerciseId).sort().join("|");
const patterns = new Set(base.map(exerciseSet));
assert.equal(patterns.size,base.length,"Baseline exact exercise-set duplicates require explicit audit");
const ids = new Set(base.map(w=>w.id));
const legacyAudit = auditLegacyWorkoutFocus(base,technique);
const usedHero = new Set(), coverHashes = new Set();
const dimensions = new Map();
function webpDimensions(asset) {
  if(dimensions.has(asset))return dimensions.get(asset);
  assert.match(asset,/^\/assets\/(?:workouts|workout-pilots|exercise-photos|exercise-expansion)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.webp$/,asset);
  const bytes=read("public"+asset);
  assert.equal(bytes.subarray(0,4).toString(),"RIFF",asset);
  assert.equal(bytes.subarray(8,12).toString(),"WEBP",asset);
  const kind=bytes.subarray(12,16).toString();
  const lossless=kind==="VP8L"?bytes.readUInt32LE(21):0;
  const size=kind==="VP8 "?[bytes.readUInt16LE(26)&0x3fff,bytes.readUInt16LE(28)&0x3fff]
    :kind==="VP8X"?[bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1]
    :kind==="VP8L"&&bytes[20]===0x2f?[(lossless&0x3fff)+1,((lossless>>>14)&0x3fff)+1]:null;
  assert.ok(size?.every(d=>Number.isInteger(d)&&d>0),asset+" has no valid WebP dimensions");
  dimensions.set(asset,size);
  return size;
}
const batches = readdirSync(src).filter(n=>/^batch-\d{3}\.json$/.test(n)).sort().map(n=>JSON.parse(readFileSync(new URL(n,src))));
const cards = batches.flatMap(batch=>{
  assert.equal(batch.schemaVersion,1);
  assert.equal(batch.cards.length,batch.plannedWorkouts);
  return batch.cards.map(r=>{
    assert.match(r.id,/^exp\d{3}-[a-z-]+$/);
    assert.ok(!ids.has(r.id),r.id); ids.add(r.id);
    assert.ok(["beginner","intermediate","advanced"].includes(r.difficulty));
    assert.ok(["home-none","home-basic","home-gym","gym","combined"].includes(r.location));
    for (const key of ["title","goal","description","structure"]) assert.ok(r[key]?.trim(),r.id);
    assert.ok(r.steps.length>=3&&new Set(r.steps.map(x=>x.exerciseId)).size===r.steps.length,r.id);
    const hero=technique.get(r.hero);
    assert.ok(hero?.status==="ready" && hero.illustration?.src && phases[hero.illustration.phase] && hero.trainerId);
    const focus = workoutFocus(r,technique);
    if(batch.batch===1){
      assert.ok(!usedHero.has(r.hero),r.id);
      usedHero.add(r.hero);
    }
    const allEquipment=new Set();
    let totalSecs=0;
    const exercises=r.steps.map(s=>{
      const e=library.get(s.exerciseId);
      assert.ok(e && technique.get(e.id)?.status==="ready",s.exerciseId);
      const gear=e.requiredEquipmentOptions[0];
      assert.ok(gear.every(g=>g==="bodyweight"||exerciseEquipment[g]),e.id);
      gear.filter(g=>g!=="bodyweight").forEach(g=>allEquipment.add(g));
      assert.ok([s.sets,s.min,s.max,s.restSeconds,s.rpeTarget].every(Number.isInteger)&&s.sets>0&&s.max>=s.min&&s.min>0&&s.restSeconds>=15&&s.rpeTarget>=3&&s.rpeTarget<=8&&typeof s.perSide==="boolean",r.id);
      const timed=e.unit==="сек.";
      totalSecs+=s.sets*s.max*(timed?1:3)*(s.perSide?2:1)+(s.sets-1)*s.restSeconds+45;
      return {exerciseId:s.exerciseId,phase:s.phase,sets:s.sets,...(timed?{holdSecondsMin:s.min,holdSecondsMax:s.max}:{repsMin:s.min,repsMax:s.max}),perSide:s.perSide,restSeconds:s.restSeconds,rpeTarget:s.rpeTarget,equipmentUsed:gear};
    });
    const equipment=[...allEquipment].sort();
    if(r.location==="home-none")assert.equal(equipment.length,0,r.id);
    const path="/assets/workouts/"+r.id;
    const art=hero.illustration;
    const reused=batch.batch>=2;
    const src=reused?art.src:path+"-cover.webp";
    if(r.coverThumb!=null)assert.ok(reused&&!art.thumb&&r.coverThumb===path+"-thumb.webp",`${r.id}: override must be an own thumbnail for art without a reviewed thumbnail`);
    const thumb=reused?(art.thumb??r.coverThumb):path+"-thumb.webp";
    assert.ok(thumb&&src!==thumb,`${r.id}: a distinct thumbnail is required`);
    const [width,height]=webpDimensions(src);
    assert.deepEqual(webpDimensions(thumb),[360,240],r.id+" "+thumb);
    if(reused)assert.equal(width*2,height*3,`${r.id}: reviewed original must be 3:2`);
    else {
      assert.deepEqual([width,height],[1200,800],r.id+" "+src);
      for(const asset of [src,thumb]){
        const sha=createHash("sha256").update(read("public"+asset)).digest("hex");
        assert.ok(!coverHashes.has(sha),r.id);coverHashes.add(sha);
      }
    }
    const hasPrep=batch.batch>=2&&exercises.some(x=>x.phase==="warmup");
    const hasFinish=batch.batch>=2&&exercises.some(x=>x.phase==="cooldown");
    const warmupMinutes=hasPrep?0:4, cooldownMinutes=hasFinish?0:3;
    const first=library.get(exercises[0].exerciseId).name;
    const warmup=batch.batch===1?"Начни с двух минут лёгкой ходьбы или движений на месте; затем попробуй в облегчённом темпе: «"+first+"».":hasPrep?"Выполни подготовительные подходы из списка. Они уже входят в расчёт времени.":"До основных подходов выдели 4 минуты на лёгкую подготовку: начни с двух минут ходьбы или движений на месте, затем облегчи первый подход: «"+first+"».";
    const cooldown=batch.batch===1?"Снизь темп, восстанови спокойное дыхание. Лёгкая ходьба на месте; не дожимай амплитуду через дискомфорт.":hasFinish?"Завершающие подходы из списка уже входят в расчёт времени.":"Оставь 3 минуты для лёгкого движения на месте и возвращения к спокойному дыханию.";
    const cover={src,thumb,alt:art.alt,exerciseId:r.hero,width,height,fit:"contain",origin:reused?"workout-cover-reuses-reviewed-technique":"workout-cover-from-reviewed-technique",source:art.src};
    const w={id:r.id,batch:batch.batch,trainerId:hero.trainerId,trainerName:hero.trainerId==="diana"?"Диана":"Иван",title:r.title,goal:r.goal,description:r.description,location:r.location,structure:r.structure,difficulty:r.difficulty,
      durationMinutes:Math.ceil(totalSecs/60)+warmupMinutes+cooldownMinutes,warmupMinutes,warmup,cooldownMinutes,cooldown,equipment,...focus,
      safety:["Выбирай умеренное усилие по плану, оставляй запас и не работай через боль."],cover,exercises};
    const signature=exerciseSet(w);
    assert.ok(!patterns.has(signature),w.id+" duplicates an exercise selection");patterns.add(signature);
    const effective=catalogWorkout(w,library);
    for(const [i,e] of effective.exercises.entries()){
      assert.deepEqual(e.equipmentUsed,exercises[i].equipmentUsed,e.id);
      assert.equal(e.rpeTarget,exercises[i].rpeTarget,e.id);
      assert.notEqual(recordedLoadKind(e),"unknown",e.id);
    }
    return w;
  });
});
const serialized=JSON.stringify({schemaVersion:1,cards})+"\n";
const target=new URL("../public/data/catalog-expansion-v1.json",import.meta.url);
if(process.argv.includes("--check")) assert.equal(readFileSync(target,"utf8"),serialized);
else writeFileSync(target,serialized);
console.log("PASS workout preview semantic baseline + new sets:",base.length,"+",cards.length);
console.log(`PASS focus: ${legacyAudit.reviewed} archived editorial labels (${legacyAudit.secondaryOnly} supported by secondary muscle); ${cards.length} derived from the main block`);
