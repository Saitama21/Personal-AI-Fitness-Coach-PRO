import {glassMetrics,progressSeries} from "./glass-metrics.js?v=glass-2";
const fmt=n=>Math.round(n).toLocaleString("ru-RU");
const escape=value=>String(value??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
function daysLabel(series,daily=false){
 return series.map(it=>it.date.toLocaleDateString("ru-RU",daily?{weekday:"short"}:{day:"numeric",month:"short"}));
}
function dateLabels(series){
 const shortDate=d=>[d.getDate(),d.getMonth()+1].map(n=>String(n).padStart(2,"0")).join(".");
 return series.map(({date,through})=>{
   const start=shortDate(date), end=shortDate(through);
   return +date===+through ? {visual:start,full:start} : {visual:start+"–<br>"+end,full:start+"–"+end};
 });
}
function bars(series,labels,metric,name,aggregated=false){
 const limit=Math.max(1,...series.map(x=>x[metric]));
 return '<div class="lg-bars'+(aggregated?' lg-range-labels':'')+'" role="list" aria-label="'+name+'">'+series.map((x,i)=>'<span class="'+(x[metric]===0?'lg-zero':'')+'" role="listitem" aria-label="'+escape((labels[i].full??labels[i])+": "+fmt(x[metric]))+'"><i style="--bar:'+Math.max(x[metric]>0?5:1,x[metric]/limit*100)+'%"></i><small>'+(labels[i].visual??labels[i])+'</small></span>').join("")+'</div>';
}
export function todayGlass(s){
 const {week,rings}=glassMetrics(s), colors=["var(--lg-coral)","var(--lg-mint)","var(--lg-violet)"];
 return '<section class="lg-today"><h1>Сегодня</h1><div class="lg-rings" role="img" aria-label="'+escape(rings.map(r=>r.name+": "+r.value).join("; "))+'"><svg viewBox="0 0 222 222" aria-hidden="true">'+rings.map((r,i)=>'<circle class="lg-ring-track" cx="111" cy="111" r="'+(94-20*i)+'"/>'+(r.percent===null?'':'<circle class="lg-ring-fill" cx="111" cy="111" r="'+(94-20*i)+'" pathLength="100" style="--amount:'+r.percent+';--ring:'+colors[i]+'" />')).join("")+'</svg><b>'+(rings[0].percent===null?"—":rings[0].percent+"%")+'</b></div><div class="lg-ring-keys">'+rings.map((r,i)=>'<div><small><i style="--ring:'+colors[i]+'"></i>'+r.name+'</small><strong>'+r.value+'</strong></div>').join("")+'</div><section class="lg-chart"><h2>Ритм недели</h2>'+bars(week,daysLabel(week,true),"minutes","Минуты тренировок по дням")+'</section></section>';
}
export function glassProgress(s,now=new Date()){
 const {series,period}=progressSeries(s,now);
 const labels=dateLabels(series),limit=Math.max(1,...series.map(x=>x.volume));
 const points=series.map((x,i)=>[15+i*(280/Math.max(1,series.length-1)),95-x.volume/limit*80]);
 // Monotone cubic segments never overshoot the measured bucket values.
 const line=points.reduce((p,[x,y],i)=>{if(!i)return "M"+x+" "+y;const [px,py]=points[i-1],m=(x+px)/2;return p+" C"+m+" "+py+","+m+" "+y+","+x+" "+y;},"");
 const volume=series.map((x,i)=>labels[i].full+": "+fmt(x.volume)).join("; ");
 return '<section class="lg-chart"><h2>Активность '+(period===7?'по дням':'по интервалам')+'</h2>'+bars(series,labels,"count","Завершённые тренировки",period!==7)+'</section><section class="lg-chart"><h2>Объём <small>кг·повт.</small></h2>'+(series.some(x=>x.volume)?'<svg class="lg-volume" viewBox="0 0 310 110" role="img" aria-label="'+escape(volume)+'"><defs><linearGradient id="lg-volume-fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#f64e9b" stop-opacity=".35"/><stop offset="1" stop-color="#f64e9b" stop-opacity="0"/></linearGradient></defs><path d="M15 25H295 M15 60H295 M15 95H295" class="lg-axes"/><path d="'+line+' L295 95 L15 95 Z" fill="url(#lg-volume-fill)"/><path class="lg-volume-line" d="'+line+'" /></svg><div class="lg-ticks">'+labels.map(x=>'<small>'+x.visual+'</small>').join("")+'</div>':'<p class="subtle">За этот период ещё нет записей с рабочим весом.</p>')+'</section>';
}
