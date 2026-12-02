import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root=new URL("../",import.meta.url);
const catalogPath="public/data/catalog-v2.json";
const catalogBytes=readFileSync(new URL(catalogPath,root));
const {cards:workouts}=JSON.parse(catalogBytes);
const byId=new Map();
function add(a,key,n){
 assert.ok(Number.isInteger(n)&&n>=0,key);
 if(!a[key])a[key]=[n,n];
 else {a[key][0]=Math.min(a[key][0],n);a[key][1]=Math.max(a[key][1],n);}
}
for(const workout of workouts){
 for(const row of workout.exercises){
   const a=byId.get(row.exerciseId)??{id:row.exerciseId,occurrences:0,perSideOccurrences:0,observed:{},units:new Set()};
   byId.set(row.exerciseId,a);
   a.occurrences++;
   assert.equal(typeof row.perSide,"boolean",row.exerciseId);
   if(row.perSide)a.perSideOccurrences++;
   add(a.observed,"sets",row.sets);
   add(a.observed,"restSeconds",row.restSeconds);
   let rowUnits=0;
   for(const [min,max,key,unit] of [["repsMin","repsMax","reps","reps"],["holdSecondsMin","holdSecondsMax","holdSeconds","time"]]){
     const left=row[min],right=row[max];
     if(left===undefined&&right===undefined)continue;
     assert.ok(left>0&&right>=left,row.exerciseId);
     add(a.observed,key,left);add(a.observed,key,right);a.units.add(unit);rowUnits++;
   }
   assert.ok(rowUnits>0,row.exerciseId);
 }
}
const data={schemaVersion:1,source:catalogPath,sourceSha256:createHash("sha256").update(catalogBytes).digest("hex"),meaning:"Historical workout values, not editorial exercise recommendations or individual prescriptions.",cards:[...byId.values()].sort((a,b)=>a.id<b.id?-1:1).map(a=>({...a,units:[...a.units].sort()}))};
const target=new URL("content/expansion/baseline-workout-usage.json",root);
const formatted=JSON.stringify(data,null,2)+"\n";
if(process.argv.includes("--check")){
 assert.equal(readFileSync(target,"utf8"),formatted);
 console.log(`PASS: ${data.cards.length} exercise IDs, ${workouts.length} legacy workouts, ${data.cards.reduce((n,c)=>n+c.occurrences,0)} prescriptions linked`);
}else writeFileSync(target,formatted);
