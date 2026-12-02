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
const cohorts=Object.entries(cards.reduce((a,c)=>(a[c.trainerId]=(a[c.trainerId]||0)+1,a),{})).sort();
const provisional=Object.fromEntries(Object.keys(j("content/expansion/contract.json").categoryTargets).map(k=>[k,0]));
const drafts=readdirSync(new URL("content/expansion/",root)).filter(f=>/^batch-\d+\.json$/.test(f)).flatMap(f=>j("content/expansion/"+f).cards);
const seen=new Set(), signatures=new Set(), candidatePhotoHashes=new Set();
for(const c of drafts){
 assert.match(c.id,/^[a-z][a-z0-9_]+$/);
 assert.ok(!oldIds.has(c.id)&&!seen.has(c.id),c.id);
 assert.ok(c.nameRu && c.nameEn && c.category in provisional,c.id);
 for(const key of fields.filter(k=>k!=="nameEn")) assert.ok(c[key]!==undefined&&c[key]!==null,c.id+":"+key);
 assert.ok(c.technique.length>=3&&c.technique.length<=6&&c.mistakes.length>0&&c.mistakes.every(m=>m.error&&m.fix),c.id);
 assert.ok(c.muscles.primary?.length&&Array.isArray(c.muscles.secondary)&&c.equipment.length && c.sources.length&&c.sources.every(x=>x.url.startsWith("https://")),c.id);
 assert.ok(["draft","ready"].includes(c.status),c.id);
 seen.add(c.id);assert.ok(!signatures.has(c.movementSignature),c.id);
 signatures.add(c.movementSignature);provisional[c.category]++;
 if(c.status==="ready"){
   assert.ok(c.photo?.visualCheck==="pass"&&["ivan","diana"].includes(c.photo.trainer)&&c.photo.alt,c.id);
   assert.ok(c.photo.reviewDate&&c.photo.reviewNote&&Array.isArray(c.photo.additional),c.id);
   for (const phase of c.photo.additional) assert.ok(phase.alt&&phase.full&&phase.thumb,c.id);
   for(const p of [c.photo.full,c.photo.thumb,...c.photo.additional.flatMap(x=>[x.full,x.thumb])]){
     const b=r("public"+p.path);assert.equal(sha(b),p.sha256,c.id);assert.equal(p.bytes,b.length,c.id);assert.equal(p.width*2,p.height*3,c.id);
     assert.equal(b.subarray(8,12).toString(),"WEBP",c.id);
     const h=sha(b);assert.ok(!candidatePhotoHashes.has(h),c.id+" duplicate photo");
     candidatePhotoHashes.add(h);
   }
 }
}
const report={baseline:{exercises:cards.length,workouts:workouts.length,photoReady:cards.length,photoTrainers:Object.fromEntries(cohorts),samePublicImages:images.length,publicImageBytes:images.reduce((n,i)=>n+i.bytes,0),exerciseIndexBytes:r("public/data/exercise-cards.json").length,assetsWithoutDedicatedThumb:cards.length,missingAsStructuredFields:gaps},authoring:{candidates:drafts.length,ready:drafts.filter(c=>c.status==="ready").length,byCategory:provisional}};
console.log(JSON.stringify(report,null,2));
