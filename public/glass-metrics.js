import {historicDuration} from "./workout-timer.js";
import {workoutStatus} from "./workout-state.js?v=glass-2";
function localDay(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function validDate(value){if(!value)return null;const date=new Date(value);return Number.isFinite(date.getTime())?date:null;}
export function volumeOf(log) {
 return (log.entries||[]).filter(e=>e.unit==="кг").flatMap(e=>e.sets||[]).filter(s=>s.done!==false).reduce((v,s)=>v+Math.max(0,Number(s.weight)||0)*Math.max(0,Number(s.reps)||0),0);
}
function buckets(logs, start, through, block){
 const series=[];for(let d=start;d<=through;d=addDays(d,block)){
  const throughBucket=addDays(d,block-1) < through ? addDays(d,block-1) : through;
  const end=addDays(throughBucket,1);
  const segment=logs.filter(l=>l.date>=d&&l.date<end&&l.date<addDays(through,1));
  series.push({date:d,through:throughBucket,count:segment.length,minutes:segment.reduce((v,l)=>v+historicDuration(l).countedSeconds/60,0),volume:segment.reduce((v,l)=>v+volumeOf(l),0)});
 }
 return series;
}
export function glassMetrics(state, now=new Date()){
 const today=localDay(now);
 const logs=state.logs.map(l=>({...l,date:validDate(l.createdAt)})).filter(l=>l.date&&l.date<=now&&workoutStatus(l)==="completed");
 const weekStart=addDays(today,-((today.getDay()+6)%7));
 const week=buckets(logs,weekStart,addDays(weekStart,6),1);
 const planned=state.plan?.workouts?.length||0;
 const planDone=state.plan?.workouts?.filter(x=>x.status==="done").length||0;
 const weekMinutes=Math.round(week.reduce((n,b)=>n+b.minutes,0));
 const target=Math.max(0,Number(state.profile?.duration || 0)*Number(state.profile?.daysPerWeek || 0));
 const readiness=state.analyses?.filter(a=>a.metrics?.completion == null || a.metrics.completion === 100).at(-1)?.metrics?.readiness;
 const goal=(v,t)=>t>0?Math.min(100,Math.round(v/t*100)):null;
 return {week,rings:[
  {name:"Программа",value:planned?planDone+" / "+planned:"—",percent:goal(planDone,planned),color:"coral"},
  {name:"Минуты недели",value:target?weekMinutes+" / "+target+" мин":weekMinutes+" мин",percent:goal(weekMinutes,target),color:"mint"},
  {name:"Готовность",value:Number.isFinite(readiness)?readiness+"%":"—",percent:Number.isFinite(readiness)?Math.min(100,Math.max(0,readiness)):null,color:"violet"}
 ]};
}
export function progressSeries(state,now=new Date()){
 const period=[7,30,90,365].includes(Number(state.period))?Number(state.period):30;
 const through=localDay(now),start=addDays(through,1-period);
 const history=state.logs.map((l,logIndex)=>({...l,logIndex,date:validDate(l.createdAt)})).filter(l=>l.date&&l.date>=start&&l.date<=now).sort((a,b)=>a.date-b.date);
 const logs=history.filter(l=>workoutStatus(l)==="completed");
 const block=period===7?1:period===30?5:period===90?15:61;
 return {logs,history,series:buckets(logs,start,through,block),period};
}
