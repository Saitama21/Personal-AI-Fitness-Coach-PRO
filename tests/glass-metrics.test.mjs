import test from "node:test";
import assert from "node:assert/strict";
import {glassMetrics,progressSeries,volumeOf} from "../public/glass-metrics.js";
import {glassProgress} from "../public/glass-views.js";
import {progressView} from "../public/forma-v2.js";
import {recordedRpe,workoutStatus} from "../public/workout-state.js";
const now=new Date(2026,11,2,12);
const log=offset=>({createdAt:new Date(2026,11,2-offset,9).toISOString(),duration:1800,durationSource:"active",entries:[{unit:"кг",sets:[{weight:20,reps:8,done:true}]},{unit:"сек.",sets:[{weight:10,reps:15,done:true}]}]});
const state={logs:[log(0),log(1),log(7),log(62),log(-1)],plan:{workouts:[{status:"done"},{status:"today"},{status:"planned"}]},profile:{duration:45,daysPerWeek:3},analyses:[{metrics:{readiness:80}}],period:"30"};
test("rings only show locally recorded values and explicit plan targets",()=>{
 const m=glassMetrics(state,now);
 assert.equal(m.week.length,7);
 assert.deepEqual(m.rings.map(x=>x.percent),[33,44,80]);
 assert.equal(glassMetrics({...state,analyses:[]},now).rings[2].percent,null);
});
test("periods include real local calendar dates and recorded completed load only",()=>{
 const oneLog=log(0);
 oneLog.entries[0].sets.push({weight:25,reps:10,done:false});
 assert.equal(volumeOf(oneLog),160);
 const week=progressSeries({...state,period:"7"},now);
 assert.equal(week.series.length,7);
 assert.equal(week.series.reduce((v,b)=>v+b.volume,0),320);
 assert.equal(progressSeries(state,now).series.reduce((v,b)=>v+b.volume,0),480);
});


test("an abandoned legacy log stays in history without inflating completed counts, RPE, or time",()=>{
 const abandoned={title:"Пробная тренировка",createdAt:new Date(2026,11,2,10).toISOString(),duration:60,metrics:{avgRpe:7},entries:[{rpe:7,sets:[{done:false,reps:8,weight:30}]}]};
 const done={...log(0),title:"Готовая тренировка"};
 const input={logs:[abandoned,done],period:"30",analyses:[{metrics:{completion:0,readiness:80}}]};
 const data=progressSeries(input,now);
 assert.equal(workoutStatus(abandoned),"incomplete");
 assert.equal(data.history.length,2);
 assert.equal(data.logs.length,1);
 assert.equal(data.series.at(-1).minutes,30);
 assert.equal(recordedRpe(abandoned.entries[0]),null);
 assert.equal(recordedRpe({rpe:8,rpeRecorded:true}),8);
 assert.equal(glassMetrics(input,now).rings.at(-1).percent,null);
 const markup=progressView(input,new Map(),volumeOf,now);
 assert.match(markup,/Пробная тренировка.*Не завершена/);
 assert.match(markup,/Готовая тренировка.*Завершена/);
 assert.match(markup,/Средний RPE \(посл\.\)<\/small><strong>—/);
});

test("monthly buckets name both inclusive local dates, not just 28 November",()=>{
 const finalBucket=progressSeries({logs:[log(0)],period:"30"},now).series.at(-1);
 assert.equal(finalBucket.date.getMonth(),10);
 assert.equal(finalBucket.date.getDate(),28);
 assert.equal(finalBucket.through.getMonth(),11);
 assert.equal(finalBucket.through.getDate(),2);
 assert.match(glassProgress({logs:[log(0)],period:"30"},now),/aria-label="28\.11–02\.12: 1"/);
 assert.match(glassProgress({logs:[log(0)],period:"30"},now),/28\.11–<br>02\.12/);
});

test("periods follow the local calendar across midnight and DST",()=>{
 const localNow=new Date(2026,2,30,0,2);
 const beforeMidnight={...log(0),createdAt:new Date(2026,2,29,23,59).toISOString()};
 const afterMidnight={...log(0),createdAt:new Date(2026,2,30,0,1).toISOString()};
 const data=progressSeries({logs:[beforeMidnight,afterMidnight],period:7},localNow);
 assert.equal(data.series.at(-2).date.getDate(),29);
 assert.equal(data.series.at(-2).count,1);
 assert.equal(data.series.at(-1).date.getDate(),30);
 assert.equal(data.series.at(-1).count,1);
});
