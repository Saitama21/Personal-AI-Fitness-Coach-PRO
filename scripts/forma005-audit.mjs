import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolveWorkoutPhoto} from "../public/exercise-cards.js";
const root=new URL("../",import.meta.url);
const r=p=>readFileSync(new URL(p,root));
const j=p=>JSON.parse(r(p));
const sha=b=>createHash("sha256").update(b).digest("hex");
const {cards}=j("public/data/exercise-cards.json"),{cards:workouts}=j("public/data/catalog-v2.json"),raw=j("public/data/workouts/manifest.json");
const oldIds=new Set(cards.map(c=>c.id));
assert.equal(oldIds.size,cards.length);
assert.equal(workouts.length,200);
assert.equal(new Set(workouts.map(c=>c.id)).size,200);
assert.ok(workouts.every(c=>c.exercises.every(e=>oldIds.has(e.exerciseId))));
const photoFiles=[...new Set([...cards.map(c=>c.illustration?.src),...workouts.map(c=>resolveWorkoutPhoto(cards,workouts,c)?.src)].filter(Boolean))];
const images=photoFiles.map(path=>{const b=r("public"+path);assert.equal(b.subarray(8,12).toString(),"WEBP");return {bytes:b.length,hash:sha(b)};});
assert.equal(images.length,new Set(images.map(i=>i.hash)).size);
assert.equal(cards.filter(c=>c.status==="ready").length,80);
for(const item of raw.cards){assert.equal(sha(r("public"+item.record)),item.recordSha256);assert.equal(sha(r("public"+item.cover)),item.coverSha256);}
const fields=["nameEn","category","subcategory","location","startingPosition","breathing","precautions","prescription","measurement","regressions","progressions","alternatives","sources"];
const gaps=Object.fromEntries(fields.map(k=>[k,cards.filter(c=>!c[k]).length]));
const classification=j("content/expansion/baseline-classification.json");
assert.equal(classification.schemaVersion,1);
assert.equal(classification.status,"partial");
assert.deepEqual(classification.fieldCoverage,["nameEn","category","subcategory","location"]);
assert.equal(classification.cards.length,cards.length);
const classifiedIds=new Set(classification.cards.map(c=>c.id));
assert.equal(classifiedIds.size,oldIds.size);
assert.ok([...classifiedIds].every(id=>oldIds.has(id)));
const englishNames=new Set();
for(const c of classification.cards){
 assert.ok(c.category in j("content/expansion/contract.json").categoryTargets,c.id);
 assert.match(c.subcategory,/^[a-z][a-z0-9_]+$/,c.id);
 assert.ok(c.location.length&&new Set(c.location).size===c.location.length&&c.location.every(k=>["home","gym","outdoors"].includes(k)),c.id);
 assert.ok(c.nameEn.trim().length&&/[a-z]/i.test(c.nameEn)&&!/[а-яё]/iu.test(c.nameEn),c.id);
 const name=c.nameEn.trim().toLowerCase();
 assert.ok(!englishNames.has(name),c.id+": duplicate EN title");englishNames.add(name);
}
const usage=j("content/expansion/baseline-workout-usage.json");
assert.equal(usage.sourceSha256,sha(r("public/data/catalog-v2.json")));
assert.equal(usage.cards.length,oldIds.size);
assert.equal(new Set(usage.cards.map(c=>c.id)).size,oldIds.size);
assert.ok(usage.cards.every(c=>oldIds.has(c.id)));
const linkedPrescriptions=usage.cards.reduce((n,c)=>n+c.occurrences,0);
assert.equal(linkedPrescriptions,workouts.reduce((n,c)=>n+c.exercises.length,0));
const baselineTechnique=readdirSync(new URL("content/expansion/",root)).filter(f=>/^baseline-technique-\d+\.json$/.test(f)).flatMap(f=>{
 const batch=j("content/expansion/"+f);
 assert.equal(batch.schemaVersion,1);assert.equal(batch.status,"partial");return batch.cards;
});
const baselineTechniqueIds=new Set();
for(const c of baselineTechnique){
 assert.ok(oldIds.has(c.id)&&!baselineTechniqueIds.has(c.id),c.id);
 baselineTechniqueIds.add(c.id);
 assert.ok(c.startingPosition?.trim()&&c.breathing?.trim(),c.id);
 for(const k of ["precautions","regressions","progressions"]){assert.ok(c[k]?.length&&c[k].every(v=>v.trim()),c.id+":"+k);}
 assert.ok(c.alternatives?.every(id=>oldIds.has(id)&&id!==c.id),c.id);
 assert.ok(c.sources?.length&&c.sources.every(v=>v.url.startsWith("https://")&&v.use?.trim()),c.id);
}
const cohorts=Object.entries(cards.reduce((a,c)=>(a[c.trainerId]=(a[c.trainerId]||0)+1,a),{})).sort();
const provisional=Object.fromEntries(Object.keys(j("content/expansion/contract.json").categoryTargets).map(k=>[k,0]));
const drafts=readdirSync(new URL("content/expansion/",root)).filter(f=>/^batch-\d+\.json$/.test(f)).flatMap(f=>j("content/expansion/"+f).cards);
const readyByCategory=Object.fromEntries(Object.keys(provisional).map(k=>[k,0]));
const seen=new Set(), signatures=new Set(), candidatePhotoHashes=new Set(images.map(i=>i.hash));
const candidateIds=new Set(drafts.map(c=>c.id));
const contract=j("content/expansion/contract.json");
let authoredImageCount=0;
function webpDimensions(b){
 assert.equal(b.toString("ascii",0,4),"RIFF");
 assert.equal(b.readUInt32LE(4)+8,b.length);
 assert.equal(b.toString("ascii",8,12),"WEBP");
 for(let i=12;i+8<=b.length;){
   const type=b.toString("ascii",i,i+4), size=b.readUInt32LE(i+4), p=i+8;
   assert.ok(p+size<=b.length);
   if(type==="VP8X"){assert.ok(size>=10);return [1+b.readUIntLE(p+4,3),1+b.readUIntLE(p+7,3)];}
   if(type==="VP8L"){assert.ok(size>=5&&b[p]===0x2f);let n=b.readUInt32LE(p+1);return [1+(n&0x3fff),1+((n>>>14)&0x3fff)];}
   if(type==="VP8 "){assert.ok(size>=10&&b.readUIntLE(p+3,3)===0x2a019d);return [b.readUInt16LE(p+6)&0x3fff,b.readUInt16LE(p+8)&0x3fff];}
   i=p+size+(size%2);
 }
 throw Error("WebP image chunk not found");
}
const baselineThumbs=j("content/expansion/baseline-thumbnails.json");
assert.equal(baselineThumbs.schemaVersion,1);
assert.equal(baselineThumbs.status,"partial");
const thumbIds=new Set();
for(const t of baselineThumbs.cards){
 assert.ok(oldIds.has(t.id)&&!thumbIds.has(t.id),t.id);
 thumbIds.add(t.id);
 assert.equal(t.original,cards.find(c=>c.id===t.id).illustration.src);
 assert.equal(t.originalSha256,sha(r("public"+t.original)));
 assert.equal(t.path,`/assets/exercise-expansion/baseline-thumbs/${t.id}-thumb.webp`);
 const b=r("public"+t.path);
 assert.equal(t.bytes,b.length);
 assert.equal(t.sha256,sha(b));
 assert.deepEqual(webpDimensions(b),[360,240]);
 assert.deepEqual([t.width,t.height],[360,240]);
 assert.ok(t.reviewNote?.trim(),t.id);
 assert.ok(!candidatePhotoHashes.has(t.sha256),t.id+" duplicate thumbnail");
 candidatePhotoHashes.add(t.sha256);
}
const titleKey=s=>s.normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\p{N}]/gu,"");
const candidateEn=new Set(classification.cards.map(c=>titleKey(c.nameEn)));
const candidateRu=new Set(cards.map(c=>titleKey(c.name)));
for(const c of drafts){
 assert.match(c.id,/^[a-z][a-z0-9_]+$/);
 assert.ok(!oldIds.has(c.id)&&!seen.has(c.id),c.id);
 assert.ok(c.nameRu && c.nameEn && c.category in provisional,c.id);
 for(const [title,keys] of [[c.nameEn,candidateEn],[c.nameRu,candidateRu]]){
   const key=titleKey(title);assert.ok(key&&!keys.has(key),c.id+": duplicate title: "+title);keys.add(key);
 }
 for(const key of fields.filter(k=>k!=="nameEn")) assert.ok(c[key]!==undefined&&c[key]!==null,c.id+":"+key);
 assert.ok(c.technique.length>=3&&c.technique.length<=6&&c.mistakes.length>0&&c.mistakes.every(m=>m.error&&m.fix),c.id);
 assert.ok(c.muscles.primary?.length&&Array.isArray(c.muscles.secondary)&&c.equipment.length && c.sources.length&&c.sources.every(x=>x.url.startsWith("https://")),c.id);
 assert.ok(["draft","ready"].includes(c.status),c.id);
 assert.ok(Array.isArray(c.alternatives) && c.alternatives.every(a=>a!==c.id&&(oldIds.has(a)||candidateIds.has(a))),c.id+": alternatives");
 assert.ok(c.measurement.length&&c.measurement.every(m=>contract.rules.measurement.includes(m)),c.id+": measurement");
 for(const key of ["sets","repetitions","workSeconds","restSeconds"]){
   const v=c.prescription[key];
   assert.ok((v===null&&["repetitions","workSeconds"].includes(key))||
     (Array.isArray(v)&&v.length===2&&v.every(Number.isInteger)&&v[0]>=0&&v[1]>=v[0]),c.id+": "+key);
 }
 seen.add(c.id);assert.ok(!signatures.has(c.movementSignature),c.id);
 signatures.add(c.movementSignature);provisional[c.category]++;
 if(c.status==="draft") assert.equal(c.photo,null,c.id+": draft photo must not enter the release count");
 if(c.status==="ready"){
   readyByCategory[c.category]++;
   assert.ok(c.photo?.visualCheck==="pass"&&["ivan","diana"].includes(c.photo.trainer)&&c.photo.alt,c.id);
   assert.ok(c.photo.reviewDate&&c.photo.reviewNote&&Array.isArray(c.photo.additional),c.id);
   const phases=[c.photo,...c.photo.additional];
   assert.equal(new Set(phases.map(p=>p.phase)).size,phases.length,c.id+": duplicate phases");
   for(const phase of phases){
     assert.ok(phase.alt&&phase.full&&phase.thumb&&contract.rules.photoPhases.includes(phase.phase),c.id);
     authoredImageCount++;
     for(const [p,w,h] of [[phase.full,1200,800],[phase.thumb,360,240]]){
       assert.match(p.path,/^\/assets\/exercise-expansion\/\d{3}\/[a-z0-9_-]+\.webp$/);
       const b=r("public"+p.path);
       assert.equal(sha(b),p.sha256,c.id);
       assert.equal(p.bytes,b.length,c.id);
       assert.deepEqual([p.width,p.height],[w,h],c.id);
       assert.deepEqual(webpDimensions(b),[w,h],c.id);
       const hash=sha(b);assert.ok(!candidatePhotoHashes.has(hash),c.id+" duplicate photo");
       candidatePhotoHashes.add(hash);
     }
   }
 }
}
const report={baseline:{exercises:cards.length,workouts:workouts.length,photoReady:cards.length,photoTrainers:Object.fromEntries(cohorts),samePublicImages:images.length,publicImageBytes:images.reduce((n,i)=>n+i.bytes,0),exerciseIndexBytes:r("public/data/exercise-cards.json").length,assetsWithoutDedicatedThumb:cards.length-thumbIds.size,missingAsStructuredFields:gaps},authoring:{baselineThumbnails:{verified:thumbIds.size},baselineClassification:{records:classifiedIds.size,fields:classification.fieldCoverage,fullyReverified:0},baselineWorkoutUsage:{records:usage.cards.length,linkedPrescriptions},baselineTechnique:{partiallyReviewed:baselineTechniqueIds.size},candidates:drafts.length,ready:drafts.filter(c=>c.status==="ready").length,originalPhotos:authoredImageCount,thumbnails:authoredImageCount,byCategory:provisional,readyByCategory}};
console.log(JSON.stringify(report,null,2));
