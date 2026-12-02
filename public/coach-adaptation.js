export function dumbbellRestriction(message) {
  const s=String(message||"").toLowerCase().replace(/ё/g,"е");
  if (!/только|лише|лишь|єдин|only|nothing but/u.test(s) || !/гантел|dumbbell/u.test(s)) return null;
  const match=s.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:кг|кіло|kg|килограмм)/u);
  const kg=match?Number(match[1].replace(",",".")):null;
  return {equipment:["bodyweight","dumbbells"],maxDumbbellKg:kg>0&&kg<=80?kg:null};
}

function capExercise(exercise,kg) {
  if (kg===null||exercise.loadMode!=="external"||exercise.unit!=="кг") return exercise;
  return {...exercise,suggestedWeight:Math.min(kg,Number(exercise.suggestedWeight)||0),plannedWeight:Math.min(kg,Number(exercise.plannedWeight)||0)};
}

export function capAdaptedPlan(plan,kg) {
  if (!plan || !Number.isFinite(kg) || kg<=0) return plan;
  for (const workouts of [plan.workouts||[],...(plan.weeks||[]).map(w=>w.workouts||[])]) {
    for (const workout of workouts) if (workout.status!=="done") workout.exercises=workout.exercises.map(e=>capExercise(e,kg));
  }
  return plan;
}

export function previewDumbbellAdaptation({profile,plan,restriction,generate,compatible,alternatives,exerciseById}) {
  if (!plan?.id||!Array.isArray(plan.weeks)) return null;
  const nextProfile={...profile,trainingLocation:"home",equipment:[...restriction.equipment],maxDumbbellKg:restriction.maxDumbbellKg};
  const proposed=generate(nextProfile,{cycleNumber:plan.cycleNumber});
  const nextPlan=structuredClone(plan);
  const changes=new Map(), omitted=new Set();
  const week=plan.week||1;
  const mapping=(current,newWorkouts)=>{
    return current.map((workout,index)=>{
      if (workout.status==="done") return workout;
      const replacement=newWorkouts.find(w=>w.dayIndex===workout.dayIndex)||newWorkouts[index];
      if (!replacement) return workout;
      let used=new Set();
      const output=[];
      for (const old of workout.exercises||[]) {
        const meta=exerciseById[old.id];
        if (meta&&compatible(meta,nextProfile)&&!used.has(old.id)) {
          used.add(old.id);output.push(capExercise(old,restriction.maxDumbbellKg));continue;
        }
        let same=replacement.exercises.find(e=>e.movementPattern===old.movementPattern&&e.unit===old.unit&&!used.has(e.id)&&compatible(exerciseById[e.id],nextProfile));
        if (!same) {
          const alt=alternatives({exerciseId:old.id,profile:nextProfile,excludeIds:[...used],limit:8}).find(e=>exerciseById[e.id]?.unit===old.unit);
          if (alt) {
            const meta=exerciseById[alt.id];
            const external=meta.unit==="кг"&&meta.requiredEquipmentOptions.some(opt=>opt.includes("dumbbells")&&opt.every(i=>nextProfile.equipment.includes(i)));
            same={...old,id:meta.id,name:meta.name,muscle:meta.muscle,movementPattern:meta.movementPattern,exerciseType:meta.exerciseType,unit:meta.unit,loadMode:meta.unit==="кг"?(external?"external":"bodyweight"):"none",suggestedWeight:0,plannedWeight:0};
          }
        }
        if (!same) {omitted.add(old.name);continue;}
        used.add(same.id);changes.set(old.name+"→"+same.name,{from:old.name,to:same.name});
        output.push(capExercise({...same,sets:old.sets,target:old.target,repRange:old.repRange,rest:old.rest,rpeTarget:old.rpeTarget},restriction.maxDumbbellKg));
      }
      return {...workout,exercises:output};
    });
  };
  for (const item of nextPlan.weeks) {
    if (item.week<week) continue;
    const proposal=proposed.weeks.find(w=>w.week===item.week);
    if (!proposal) continue;
    item.workouts=mapping(item.week===week?structuredClone(plan.workouts):item.workouts,proposal.workouts);
  }
  nextPlan.workouts=structuredClone(nextPlan.weeks.find(w=>w.week===week)?.workouts||plan.workouts);
  nextPlan.coverage={...proposed.coverage,...(omitted.size?{status:"limited"}:{})};
  nextPlan.equipmentAdaptation={maxDumbbellKg:restriction.maxDumbbellKg,omitted:[...omitted]};
  return {profile:nextProfile,plan:nextPlan,changes:[...changes.values()],omitted:[...omitted],hasEmptyWorkout:nextPlan.weeks.some(w=>w.week>=week&&w.workouts?.some(item=>item.status!=="done"&&!item.exercises?.length))};
}
