import assert from "node:assert/strict";
import test from "node:test";
import {checkedProfileEdit, inventoryDumbbells, equipmentNames} from "../public/profile-edit.js";
import {dumbbellRestriction, previewPlanUpdate} from "../public/coach-adaptation.js";
import {generatePlan} from "../src/plan-engine.js";
const originalProfile={name:"Профиль",sex:"female",age:34,height:170,weight:64,daysPerWeek:3,duration:45,trainingDays:[0,2,4],trainingLocation:"gym",goal:"muscle",level:"beginner",focus:"balanced",equipment:["bodyweight","dumbbells","barbell","bench","rack","cable","machine"]};
test("profile saves distinct dumbbell modes and categories with privacy-safe user state",()=>{
 assert.equal(inventoryDumbbells(["dumbbells"],"fixed","5,5").maxDumbbellKg,5.5);
 assert.throws(()=>inventoryDumbbells(["dumbbells"],"fixed",""));
 assert.throws(()=>inventoryDumbbells(["dumbbells"],"adjustable","500"));
 assert.deepEqual(inventoryDumbbells(["bodyweight"],"fixed","5"),{dumbbellMode:null,maxDumbbellKg:null});
 for(const e of ["kettlebell","band","band_anchor","band_high_anchor","parallel_bars","pullup_bar","bench","machine","cable","dumbbells","barbell"])assert.ok(equipmentNames[e]);
 const before=structuredClone(originalProfile);
 const next=checkedProfileEdit(originalProfile,{...originalProfile,trainingLocation:"home",equipment:["dumbbells","band"],dumbbellMode:"fixed",maxDumbbellKg:"5"});
 assert.equal(next.sex,"female");
 assert.deepEqual(next.equipment,["bodyweight","dumbbells","band"]);
 assert.equal(next.maxDumbbellKg,5);
 assert.deepEqual(originalProfile,before);
});
test("casual 5 kg chat recognition distinguishes fixed and adjustable and leaves combined inventory alone",()=>{
 assert.equal(dumbbellRestriction("дома тока гантэли 5кг, подстрой программу").maxDumbbellKg,5);
 assert.equal(dumbbellRestriction("Є тільки регульовані гантелі до 8 кг. Як тренуватись?").dumbbellMode,"adjustable");
 assert.equal(dumbbellRestriction("Как адаптировать план дома, гантели 5 кг и турник?"),null);
});
test("re-planning leaves completed work and plan identity untouched",()=>{
 const first=generatePlan(originalProfile);
 first.workouts[0].status="done";
 first.workouts[1].status="today";
 const snapshot=structuredClone(first);
 const next=previewPlanUpdate({profile:{...originalProfile,trainingLocation:"home",equipment:["bodyweight","dumbbells"],dumbbellMode:"fixed",maxDumbbellKg:5},plan:first,generate:generatePlan});
 assert.deepEqual(first,snapshot);
 assert.equal(next.plan.id,first.id);
 assert.equal(next.plan.week,first.week);
 assert.equal(next.plan.weeks.length,8);
 assert.deepEqual(next.plan.workouts.find(w=>w.status==="done"),first.workouts[0]);
 assert.equal(next.plan.workouts.filter(w=>w.status==="today").length,1);
 assert.equal(next.hasEmptyWorkout,false);
});
