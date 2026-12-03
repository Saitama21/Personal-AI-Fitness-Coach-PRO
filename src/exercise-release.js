import {existsSync,readFileSync} from "node:fs";
const read=file=>JSON.parse(readFileSync(new URL("./exercise-release-data/"+file,import.meta.url)));
const priorityFile=new URL("./exercise-release-data/priority-pulls.json",import.meta.url);
const originalCards=[...read("verified-52.json").cards,...(existsSync(priorityFile)?read("priority-pulls.json").cards:[]),...read("preview-batch-002.json").cards,...read("preview-batch-003.json").cards,...read("preview-batch-004.json").cards];
const photoOverrides=read("photo-overrides.json");
for(const [id,photo] of Object.entries(photoOverrides)){
 const original=originalCards.find(c=>c.id===id);
 if(!original || photo.trainer!==original.photo.trainer || photo.visualCheck!=="pass" || photo.phase!==original.photo.phase)
   throw new Error("Invalid reviewed exercise photo override: "+id);
}
export const releaseCards=originalCards.map(card=>Object.hasOwn(photoOverrides,card.id)?{...card,photo:photoOverrides[card.id]}:card);
export const releaseEquipmentToken={
 none:"bodyweight",mat:"bodyweight",wall:"wall",stable_support_nearby:"stable_support",chair:"chair",
 pull_up_bar:"pullup_bar",kettlebells:"double_kettlebell"
};
// Explicitly selected, policy-compatible planner patterns; everything else remains searchable technique.
export const plannerCatalog = Object.freeze({
 wall_sit:["isometric_knee_support","accessory"],kettlebell_deadlift:["hip_hinge","compound"],
 farmer_walk:["carry","accessory"],clamshell:["hip_abduction","accessory"],
 chair_sit_to_stand:["squat","compound"],seated_toe_raise:["ankle_dorsiflexion","accessory"],
 dumbbell_lateral_lunge:["unilateral_knee_dominant","compound"],strict_pullup:["vertical_pull","compound"],
 machine_leg_extension:["knee_extension","isolation"],machine_seated_calf:["plantar_flexion","isolation"],
 machine_hip_adduction:["hip_adduction","isolation"],double_kettlebell_front_squat:["squat","compound"],
 pike_pushup:["vertical_push","compound"],band_lateral_walk:["hip_abduction","accessory"],
 parallel_bar_support_hold:["arm_support_hold","accessory"],
 dumbbell_bent_over_row:["horizontal_pull","compound"],band_anchored_row:["horizontal_pull","compound"],
 band_anchored_pulldown:["vertical_pull","compound"]
});
const unilateral=new Set(["dumbbell_lateral_lunge","clamshell"]);
const weighted=new Set(["kettlebell_deadlift","farmer_walk","dumbbell_lateral_lunge","machine_leg_extension","machine_seated_calf","machine_hip_adduction","double_kettlebell_front_squat","dumbbell_bent_over_row"]);
const muscleAliases={
 "Широчайшие мышцы спины":"Широчайшие",
 "Ромбовидные мышцы":"Ромбовидные",
 "Задние дельтовидные мышцы":"Задние дельты",
 "Большая ягодичная мышца":"Ягодичные",
 "Задняя поверхность бедра":"Бицепс бедра"
};
export const trainingEquip=card=>card.integration?.equipment??[...new Set(card.equipment.map(v=>releaseEquipmentToken[v]??v))].filter((v,_,all)=>v!=="bodyweight"||all.length===1);
const range=value=>value?value[0]===value[1]?String(value[0]):value.join("–"):null;
export function releaseEngineExercise(card){
 const type=plannerCatalog[card.id];
 const muscles=[...new Set([...card.muscles.primary,...card.muscles.secondary].map(m=>muscleAliases[m]||m))];
 const gear=trainingEquip(card);
 const timed=card.measurement.includes("time") && !card.measurement.includes("reps");
 return {
  id:card.id,name:card.nameRu,muscle:muscles[0],muscleGroups:muscles,equipment:[...gear,...card.location],
  pattern:type?.[0]??card.subcategory,unit:timed?"сек.":(card.integration?.kind==="weight"||weighted.has(card.id))?"кг":"повт.",
  defaultReps:range(timed?card.prescription.workSeconds:card.prescription.repetitions)??"8–12",
  rest:card.prescription.restSeconds[0],cues:card.technique,avoid:card.mistakes.map(m=>m.error),
  contraindication:card.precautions.join(" "),alternative:card.regressions[0],
  movementPattern:type?.[0]??card.subcategory,primaryMuscle:muscles[0],secondaryMuscles:muscles.slice(1),
  difficulty:card.difficulty,laterality:(card.integration?.perSide??unilateral.has(card.id))?"unilateral":"bilateral",
  ...(card.integration?{perSide:card.integration.perSide, ...(timed?{timeMeaning:card.integration.kind}:{})}:{}),
  exerciseType:type?.[1]??"accessory",requiredEquipmentOptions:[gear],
  recommendedSetRange:card.prescription.sets,recommendedRpeRange:card.integration?(card.category==="cardio"?[3,5]:["mobility","stretching","balance"].includes(card.category)?[3,4]:[4,6]):[6,8],
  progression:card.progressions[0],regression:card.regressions[0],
  visualReady:true,visualIssue:null,visual:card.photo.full.path,productionReady:Boolean(type)
 };
}
