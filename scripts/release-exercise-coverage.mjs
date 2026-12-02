import {readFileSync} from "node:fs";
import {exerciseList} from "../src/exercises.js";
import {releaseCards} from "../src/exercise-release.js";
const releaseIds=new Set(releaseCards.map(c=>c.id));
const baseline=exerciseList.filter(e=>!releaseIds.has(e.id));
const browseOnly=exerciseList.filter(e=>releaseIds.has(e.id)&&!e.productionReady);
const ready=exerciseList.filter(e=>e.productionReady);
const scenarios={
 floor:["bodyweight"],floorWallChair:["bodyweight","wall","chair"],dumbbells:["bodyweight","dumbbells"],
 barbells:["bodyweight","barbell"],kettlebell:["bodyweight","kettlebell"],doubleKettlebell:["bodyweight","kettlebell","double_kettlebell"],
 looseBand:["bodyweight","band"],anchoredBand:["bodyweight","band","band_anchor","band_high_anchor"],pullupBar:["bodyweight","pullup_bar"],
 parallelBars:["bodyweight","parallel_bars"],benchDumbbells:["bodyweight","bench","dumbbells"],
 cable:["bodyweight","cable"],machines:["bodyweight","machine","leg_extension_machine","seated_calf_machine","hip_adductor_machine"]
};
const patterns={
 horizontalPush:["horizontal_push"],verticalPush:["vertical_push"],horizontalPull:["horizontal_pull"],verticalPull:["vertical_pull"],
 squat:["squat"],hinge:["hip_hinge","hip_extension"],lunge:["unilateral_knee_dominant"],
 stabilization:["anti_extension","anti_lateral_flexion","anti_rotation"],antiRotation:["anti_rotation"],carry:["carry","anti_lateral_flexion"]
};
const byPattern=(list,tokens)=>Object.fromEntries(Object.entries(patterns).map(([k,v])=>[k,list.filter(e=>e.productionReady&&v.includes(e.movementPattern)
 && (k!=="carry"||e.movementPattern==="carry"||e.id==="suitcase_carry")
 && e.requiredEquipmentOptions.some(o=>o.every(t=>tokens.includes(t)))).map(e=>e.id)]));
const publicCards=JSON.parse(readFileSync(new URL("../public/data/exercise-cards.json",import.meta.url))).cards;
const summary={
 basis:"Catalog eligibility only. No planner claims about workout balance. Legacy runtime rows mirror existing equipment aliases; those rows do not establish safe equipment for a new plan.",
 counts:{before:baseline.length,after:exerciseList.length,added:releaseCards.length,plannerEligibleAdded:releaseCards.length-browseOnly.length,
 browseOnlyAdded:browseOnly.length,photos:publicCards.filter(c=>releaseIds.has(c.id)).reduce((n,c)=>n+1+c.additionalPhotos.length,0)},
 coverage:Object.fromEntries(Object.entries(scenarios).map(([k,t])=>[k,{tokens:t,before:byPattern(baseline,t),after:byPattern(ready,t)}])),
 modules:Object.fromEntries(Object.entries({cardio:"cardio",mobility:"mobility",stretching:"stretching",warmup:"warmup_cooldown",balance:"balance"}).map(([k,c])=>[k,releaseCards.filter(r=>r.category===c).map(r=>r.id)]))
};
console.log(JSON.stringify(summary,null,2));
