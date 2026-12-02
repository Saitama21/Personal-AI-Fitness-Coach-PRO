import test from "node:test";
import assert from "node:assert/strict";
import {glassMetrics,progressSeries,volumeOf} from "../public/glass-metrics.js";
const now=new Date(2026,11,2,12);
const log=offset=>({createdAt:new Date(2026,11,2-offset,9).toISOString(),duration:1800,entries:[{unit:"кг",sets:[{weight:20,reps:8,done:true},{weight:25,reps:10,done:false}]},{unit:"сек.",sets:[{weight:10,reps:15,done:true}]}]});
const state={logs:[log(0),log(1),log(7),log(62),log(-1)],plan:{workouts:[{status:"done"},{status:"today"},{status:"planned"}]},profile:{duration:45,daysPerWeek:3},analyses:[{metrics:{readiness:80}}],period:"30"};
test("rings only show locally recorded values and explicit plan targets",()=>{
 const m=glassMetrics(state,now);
 assert.equal(m.week.length,7);
 assert.deepEqual(m.rings.map(x=>x.percent),[33,44,80]);
 assert.equal(glassMetrics({...state,analyses:[]},now).rings[2].percent,null);
});
test("periods include real local calendar dates and recorded completed load only",()=>{
 assert.equal(volumeOf(log(0)),160);
 const week=progressSeries({...state,period:"7"},now);
 assert.equal(week.series.length,7);
 assert.equal(week.series.reduce((v,b)=>v+b.volume,0),320);
 assert.equal(progressSeries(state,now).series.reduce((v,b)=>v+b.volume,0),480);
});
