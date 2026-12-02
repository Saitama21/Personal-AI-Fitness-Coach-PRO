import { constrainPrescriptionLoad } from "./engine/plan-engine.js";

export function dumbbellRestriction(message) {
  const s=String(message||"").normalize("NFKC").toLowerCase().replace(/ё/g,"е");
  const kb=/(?<![\p{L}\p{N}])(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:кг|кiло|кіло|kg|килограмм\p{L}*)(?!\p{L})/u.exec(s);
  const kg=kb?Number(kb[1].replace(",",".")):/пять к(?:г|ило)|п[’']ять к(?:г|іло)|five (?:kg|kilos?)/u.test(s)?5:null;
  const rows=/гант[еэ]л|гентел|dumbbell/u.test(s);
  const sole=/только|тільки|тока|ток\b|лише|лишь|єдин|only|nothing but|больше (?:ничего|инвентаря нет)|іншого обладнання немає/u.test(s);
  const planContext=/дом[аеу]|план|тренир|тренув|програм|workout|routine|home/u.test(s);
  if (!rows || (!sole && !(planContext && kb && /адаптир|подстро|перенастро|пересоб|підлаш|adapt|adjust/u.test(s)))) return null;
  // Never silently reinterpret a combined inventory as dumbbells only.
  if (/\b(?:barbell|kettlebell|band|bench|pull.up bar|cable)\b|штанг|гир[яеию]|резинк|експандер|эспандер|турник|турнік|брусь|брусах|скам[еь]|лавк|тренажер/u.test(s) && (!sole||/(?:и|і|та|and|плюс) (?:есть |маю |a |один )?(?:турн|скам|штанг|гир|резин|брус|тренаж|band|bench|pull.up|cable)/u.test(s))) return null;
  const cap=kg>=0.25&&kg<=80?kg:null;
  const adjustable=/регулиру|разборн|регульов|розбірн|adjustable|до \d|не больше|up to/u.test(s);
  return {equipment:["bodyweight","dumbbells"],maxDumbbellKg:cap,dumbbellMode:cap?(adjustable?"adjustable":"fixed"):null};
}

export function capAdaptedPlan(plan,kg) {
  if (!plan || !Number.isFinite(kg) || kg<=0) return plan;
  for (const workouts of [plan.workouts||[],...(plan.weeks||[]).map(w=>w.workouts||[])]) {
    for (const workout of workouts) if (workout.status!=="done") {
      workout.exercises=workout.exercises.map(e=>{
        if(e.unit!=="кг"||e.loadMode!=="external"||(e.equipmentUsed?.length&&!e.equipmentUsed.includes("dumbbells")))return e;
        const restricted={...e,maxDumbbellKg:kg};
        return {...restricted,suggestedWeight:constrainPrescriptionLoad(restricted,e.suggestedWeight),plannedWeight:constrainPrescriptionLoad(restricted,e.plannedWeight)};
      });
    }
  }
  return plan;
}

export function previewDumbbellAdaptation({profile,plan,restriction,generate}) {
  if (!plan?.id||!Array.isArray(plan.weeks)) return null;
  const nextProfile={...profile,trainingLocation:"home",equipment:[...restriction.equipment],
    maxDumbbellKg:restriction.maxDumbbellKg,dumbbellMode:restriction.dumbbellMode??(restriction.maxDumbbellKg?"fixed":null)};
  return previewPlanUpdate({profile:nextProfile,plan,generate});
}

export function previewPlanUpdate({profile,plan,generate}) {
  if (!plan?.id||!Array.isArray(plan.weeks)) return null;
  const proposed=generate(profile,{cycleNumber:plan.cycleNumber});
  const nextPlan={...structuredClone(proposed),id:plan.id,createdAt:plan.createdAt,week:plan.week};
  const changes=new Map(), omitted=new Set(), added=new Set();
  const week=plan.week||1;
  const hasDone=item=>item?.status==="done";
  const plannedFromOld=(workout,old)=>{
    if(hasDone(old))return structuredClone(old);
    if(!old){workout.exercises.forEach(e=>added.add(e.name));return workout;}
    const consumed=new Set();
    const allOldNames=new Set((old.exercises||[]).map(e=>e.id));
    for(const e of old.exercises||[]){
      const same=workout.exercises.find(n=>n.id===e.id&&!consumed.has(n.id))
        || workout.exercises.find(n=>n.movementPattern===e.movementPattern&&n.unit===e.unit&&!allOldNames.has(n.id)&&!consumed.has(n.id));
      if(!same){omitted.add(e.name);continue;}
      consumed.add(same.id);
      if(same.id!==e.id)changes.set(e.name+"→"+same.name,{from:e.name,to:same.name});
    }
    for(const e of workout.exercises)if(!consumed.has(e.id))added.add(e.name);
    return {...workout,id:old.id,status:old.status==="today"?"today":"planned"};
  };
  const pastArray=structuredClone(plan.weeks).filter(w=>w.week<week);
  nextPlan.weeks=nextPlan.weeks.filter(w=>w.week>=week).map(current=>{
    const original=current.week===week?plan.workouts:plan.weeks.find(w=>w.week===current.week)?.workouts;
    const oldByDay=new Map((original||[]).map(w=>[Number(w.dayIndex),w]));
    const workouts=current.workouts.map(w=>plannedFromOld(w,oldByDay.get(Number(w.dayIndex))));
    // Completed sessions on a day removed from the new schedule stay in the current week.
    const usedDays=new Set(workouts.map(w=>Number(w.dayIndex)));
    for(const [day,w] of oldByDay)if(!usedDays.has(day)&&hasDone(w))workouts.push(structuredClone(w));
    workouts.sort((a,b)=>a.dayIndex-b.dayIndex);
    if(current.week===week&&!workouts.some(w=>w.status==="today")) {
      const next=workouts.find(w=>w.status!=="done");
      if(next)next.status="today";
    }
    return {...current,workouts};
  });
  nextPlan.weeks=[...pastArray,...nextPlan.weeks];
  nextPlan.workouts=structuredClone(nextPlan.weeks.find(w=>w.week===week)?.workouts||plan.workouts);
  nextPlan.equipmentAdaptation={maxDumbbellKg:profile.maxDumbbellKg,omitted:[...omitted]};
  return {profile,plan:nextPlan,changes:[...changes.values()],omitted:[...omitted],added:[...added],
    hasEmptyWorkout:nextPlan.weeks.some(w=>w.week>=week&&w.workouts?.some(item=>item.status!=="done"&&!item.exercises?.length))};
}
