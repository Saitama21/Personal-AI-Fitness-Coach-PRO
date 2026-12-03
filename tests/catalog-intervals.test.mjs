import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {intervalComplete,intervalSide,startSetInterval} from "../public/workout-timer.js";

test("two countdowns are one timed set and retain identical per-side seconds",()=>{
 const source={exerciseId:"foam_roll_single_calf",setIndex:0,seconds:25,perSide:true};
 const first=startSetInterval(source,1000);
 assert.equal(first.until,26000);
 assert.equal(intervalSide(first,true),1);
 assert.equal(intervalComplete(first,true).action,"Начать вторую сторону");
 const restored=JSON.parse(JSON.stringify(first));
 const second=startSetInterval({...source,previous:restored,seconds:30},30000);
 assert.equal(second.until,55000);
 assert.equal(intervalSide(second,true),2);
 assert.match(intervalComplete(second,true).note,/Обе стороны/);
 assert.equal(startSetInterval({...source,previous:second},60000).side,1);
 const oldTimer={exerciseId:source.exerciseId,setIndex:0,until:26000};
 assert.equal(intervalSide(oldTimer,true),1);
 assert.equal(startSetInterval({...source,previous:oldTimer},30000).side,2);
 assert.equal(intervalSide(startSetInterval({...source,perSide:false},1000),false),null);
 assert.equal(intervalComplete(first,false).action,"Повторить");
});

test("explicit warmup and cooldown do not add unlisted minutes",()=>{
 const cards=JSON.parse(readFileSync(new URL("../public/data/catalog-expansion-v1.json",import.meta.url))).cards;
 const cycle=cards.find(c=>c.id==="exp006-cycle-two-long-aerobic-blocks");
 assert.equal(cycle.durationMinutes,32);
 assert.equal(cycle.warmupMinutes+cycle.cooldownMinutes,0);
 assert.equal(cycle.exercises[2].perSide,true);
 const roller=cards.find(c=>c.id==="exp007-foam-calf-and-inner-thigh");
 assert.equal(roller.durationMinutes,9);
 assert.equal(roller.warmupMinutes+roller.cooldownMinutes,0);
 for(const c of cards.filter(c=>c.batch>=2)){
  assert.equal(c.warmupMinutes,c.exercises.some(e=>e.phase==="warmup")?0:4,c.id);
  assert.equal(c.cooldownMinutes,c.exercises.some(e=>e.phase==="cooldown")?0:3,c.id);
 }
});
