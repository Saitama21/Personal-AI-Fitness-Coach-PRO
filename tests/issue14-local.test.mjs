import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emergencyCoachReply } from "../public/coach-safety.js";
import { coachReply } from "../src/ai.js";
import { exerciseList } from "../src/exercises.js";
import { canPerformExercise, findExerciseAlternatives, generatePlan } from "../src/plan-engine.js";
import { dumbbellRestriction, previewDumbbellAdaptation, capAdaptedPlan } from "../public/coach-adaptation.js";
import { checkedProfileEdit } from "../public/profile-edit.js";

test("P0: emergency overrides ordinary coaching in Russian, Ukrainian and English before network or key", async()=>{
  for (const message of [
    "Во время тренировки появилась резкая боль в груди и головокружение. Что делать?",
    "Во время жима давит за грудиной", "После бега давление в груди и слабость",
    "Болить у грудях і паморочиться голова", "I have chest pressure and feel dizzy",
    "Нет боли в груди, но сейчас задыхаюсь", "I can’t breathe right now", "На тренировке потеряла сознание",
    "Без разминки заболело в груди", "Нет аппетита и боль в груди"
  ]) {
    const reply=await coachReply({message});
    assert.ok(reply?.emergency,message);
    assert.match(reply.text,/103.*112/);
    assert.match(reply.text,/не садитесь за руль|не сідайте за кермо|do not drive/i);
    assert.doesNotMatch(reply.text,/замен|заміни|substitut|alternate exercise/i);
  }
});
test("negated symptoms and knee pain do not impersonate chest pain",()=>{
  for(const message of ["Нет боли в груди, только устали мышцы","Немає болю в грудях і немає задишки","No chest pain. Only sore calves.","Боль в груди отсутствует","Чем заменить жим гантелей дома?","Болит колено после приседаний"]){
    assert.equal(emergencyCoachReply(message),null,message);
  }
  assert.match(emergencyCoachReply("Если появится боль в груди, что делать?").text,/^Если/);
});
test("P0 mobile follow-up: colloquial compression, burning and breathing variants",async()=>{
  for(const [message,start] of [
    ["После подхода сжало грудь, кружится голова. Что делать?",/^Немедленно/],
    ["После тренировки в грудной клетке жжёт",/^Немедленно/],
    ["Після підходу здавило груди і паморочиться голова",/^Негайно/],
    ["После подхода не могу нормально дышать, что делать?",/^Немедленно/],
    ["У грудній клітці пече",/^Негайно/],
    ["Не можу вільно вдихнути після тренування",/^Негайно/],
    ["After my set my chest feels tight",/^Stop/],
    ["I can’t catch my breath",/^Stop/],
    ["Нет боли в груди и задыхаюсь",/^Немедленно/],
    ["Боль в груди отсутствует, но не могу свободно вдохнуть",/^Немедленно/],
    ["Немає болю в грудях, але мені важко дихати",/^Негайно/]
  ]){
    for(const reply of [emergencyCoachReply(message),await coachReply({message})]){
      assert.equal(reply?.emergency,true,message);
      assert.match(reply.text,start);
      assert.match(reply.text,/103.*112/);
      assert.match(reply.text,/не садитесь за руль|не сідайте за кермо|do not drive/i);
      assert.doesNotMatch(reply.text,/замен|заміни|substitut|alternate exercise|повторен/i);
    }
  }
  for(const message of [
    "В грудной клетке не жжёт",
    "Груди не болять, дихаю нормально",
    "Боли в грудной клетке нет",
    "Нет резкой боли в груди. Только устали ноги.",
    "После кардио дышу чаще, но могу разговаривать.",
    "После жима жжёт в грудных мышцах. В груди боли нет.",
    "No chest tightness. Breathing faster after a set, but can talk normally."
  ]) assert.equal(emergencyCoachReply(message),null,message);
});
const profile={name:"Диана",age:30,height:170,weight:60,sex:"female",goal:"muscle",focus:"balanced",level:"beginner",daysPerWeek:3,duration:45,trainingDays:[0,2,4],trainingLocation:"gym",equipment:["bodyweight","dumbbells","barbell","machine","bench","rack","cable"]};

test("adaptation preview is non-destructive, preserves week and finished work, only offers compatible <=5 kg",()=>{
  const exerciseById=Object.fromEntries(exerciseList.map(e=>[e.id,e]));
  const plan=generatePlan(profile);
  plan.workouts[0].status="done";
  const original=structuredClone(plan);
  const restriction=dumbbellRestriction("У меня дома только гантели по 5 кг. Как адаптировать мою программу тренировок?");
  assert.equal(restriction.maxDumbbellKg,5);
  const next=previewDumbbellAdaptation({profile,plan,restriction,generate:generatePlan,compatible:canPerformExercise,alternatives:findExerciseAlternatives,exerciseById});
  assert.deepEqual(plan,original);
  assert.equal(next.plan.id,plan.id);
  assert.equal(next.plan.week,plan.week);
  assert.deepEqual(next.plan.workouts[0],original.workouts[0]);
  assert.ok(next.changes.length>0);
  assert.equal(next.hasEmptyWorkout,false);
  for (const w of next.plan.weeks.flatMap(w=>w.workouts).filter(x=>x.status!=="done")) {
    for (const ex of w.exercises) {
      assert.ok(canPerformExercise(exerciseById[ex.id],next.profile),ex.id);
      if (ex.loadMode==="external") assert.ok(ex.plannedWeight<=5&&ex.suggestedWeight<=5,ex.id);
    }
  }
  const ex=next.plan.workouts.filter(w=>w.status!=="done").flatMap(w=>w.exercises).find(e=>e.loadMode==="external");
  ex.plannedWeight=8;
  capAdaptedPlan(next.plan,5);
  assert.ok(next.plan.workouts.filter(w=>w.status!=="done").flatMap(w=>w.exercises).filter(e=>e.loadMode==="external").every(e=>e.plannedWeight<=5));
});
test("profile editor changes only profile and preserves stored values until valid submit",()=>{
  const old={...profile,customPreference:"retain"};
  const update=checkedProfileEdit(old,{...profile,weight:"60,5"});
  assert.equal(old.weight,60);
  assert.equal(update.weight,60.5);
  assert.equal(update.sex,"female");
  assert.equal(update.customPreference,"retain");
  assert.throws(()=>checkedProfileEdit(old,{...profile,trainingDays:[0]}),/дней/);
});
test("client and server exercise projections agree on engine fields",()=>{
  const {exercises}=JSON.parse(readFileSync(new URL("../public/data/exercises-v2.json",import.meta.url)));
  assert.deepEqual(exercises,exerciseList);
});
