import test from "node:test";
import assert from "node:assert/strict";
import {
 startWorkoutClock, restoreWorkoutClock, checkpointWorkoutClock, pauseWorkoutClock, resumeWorkoutClock,
 workoutClockSnapshot, workoutClockSeconds, formatWorkoutDuration, historicDuration,
 parseWorkoutDuration, manuallyCorrectDuration
} from "../public/workout-timer.js";
import { glassMetrics, progressSeries, volumeOf } from "../public/glass-metrics.js";
import { progressView } from "../public/forma-v2.js";

test("counts a minute of active work/rest, excludes a minute paused, and resumes explicitly", () => {
 let clock=startWorkoutClock(100.4);
 for(let i=1;i<=60;i++) clock=checkpointWorkoutClock(clock,100.4+i*1000);
 assert.equal(workoutClockSeconds(clock,60100.4),60);
 clock=pauseWorkoutClock(clock,60100.4);
 assert.equal(workoutClockSeconds(clock,120100.4),60);
 clock=resumeWorkoutClock(clock,120100.4);
 assert.equal(workoutClockSeconds(clock,121100.4),61);
 assert.equal(formatWorkoutDuration(61),"01:01");
 assert.equal(formatWorkoutDuration(3600),"01:00:00");
 assert.equal(formatWorkoutDuration(3661),"01:01:01");
});

test("reload or crash restores the last persisted checkpoint on pause, ignoring time origins and suspended gaps", () => {
 let clock=checkpointWorkoutClock(startWorkoutClock(0),1500);
 const saved=workoutClockSnapshot(clock);
 assert.deepEqual(saved,{version:1,elapsedMs:1500,partial:false});
 clock=restoreWorkoutClock(JSON.parse(JSON.stringify({...saved,runningSince:1050})));
 assert.equal(clock.runningSince,null);
 assert.equal(workoutClockSeconds(clock,84000000),1);
 clock=resumeWorkoutClock(clock,6);
 assert.equal(workoutClockSeconds(clock,506),2);
 const asleep=checkpointWorkoutClock(clock,86400006);
 assert.deepEqual(asleep,{elapsedMs:1500,runningSince:null,partial:true});
});

test("ignores wall clock changes, and rejects negative, non-numeric, backwards, and excessive monotonic samples", () => {
 const clock=checkpointWorkoutClock(startWorkoutClock(0),1500);
 const realDateNow=Date.now;
 try {
   Date.now=()=>-1e13;
   assert.equal(workoutClockSeconds(clock,2500),2);
   Date.now=()=>1e13;
   assert.equal(workoutClockSeconds(clock,2500),2);
 } finally { Date.now=realDateNow; }
 for(const bad of [NaN,Infinity,-1,17_000,"1800",1300]) {
   assert.deepEqual(checkpointWorkoutClock(clock,bad),{elapsedMs:1500,runningSince:null,partial:true});
 }
 for(const bad of [undefined,{version:1,elapsedMs:-1,partial:false},{version:1,elapsedMs:NaN,partial:false},{version:1,elapsedMs:"159000000",partial:false},{version:9,elapsedMs:100,partial:false}]) {
   assert.deepEqual(restoreWorkoutClock(bad),{elapsedMs:0,runningSince:null,partial:true});
 }
 assert.equal(formatWorkoutDuration(NaN),"00:00");
});

test("legacy log is shown unverified, excluded from time totals, and manually corrected without changing exercises", () => {
 const now=new Date(2026,11,2,12);
 const entries=[{unit:"кг",sets:[{weight:20,reps:8,done:true}]}];
 const legacy={id:"legacy",title:"Старая тренировка",createdAt:new Date(2026,11,2,9).toISOString(),duration:149731,entries};
 const partial={...legacy,id:"partial",duration:61.7,durationSource:"partial"};
 const active={...legacy,id:"active",duration:299,durationSource:"active"};
 const state={logs:[legacy,partial,active],period:"30",profile:{duration:45,daysPerWeek:3}};
 const data=progressSeries(state,now);
 assert.equal(data.history.length,3);
 assert.equal(data.logs.length,3);
 assert.equal(data.series.at(-1).minutes,6);
 assert.equal(volumeOf(legacy),160);
 assert.match(progressView(state,new Map(),volumeOf,now),/Старое время: 41:35:31 \(не подтверждено\)/);
 assert.match(progressView(state,new Map(),volumeOf,now),/01:01 \(только измеренное время\)/);
 assert.equal(glassMetrics(state,now).rings[1].value,"6 / 135 мин");
 assert.equal(parseWorkoutDuration("00:32:10"),1930);
 for(const bad of ["", "-1:00:00", "00:61:00", "00:01:61", "invalid", "10:30"]) assert.equal(parseWorkoutDuration(bad),null);
 const corrected=manuallyCorrectDuration(legacy,1930);
 assert.equal(legacy.duration,149731);
 assert.equal(corrected.originalDuration,legacy.duration);
 assert.equal(corrected.entries,legacy.entries);
 assert.equal(corrected.durationSource,"manual");
 assert.equal(manuallyCorrectDuration(corrected,2000).originalDuration,legacy.duration);
 assert.equal(historicDuration(corrected).countedSeconds,1930);
 assert.equal(manuallyCorrectDuration(legacy,null),null);
});
