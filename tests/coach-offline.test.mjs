import test from "node:test";
import assert from "node:assert/strict";
import {localCoachReply} from "../public/coach-local.js";

test("emergency shortcut handles colloquial reports, mixed punctuation and localizes",()=>{
  for (const [message, locale] of [
    ["Подход закончил… грудь сдавливает, воздуха не хватает","Немедленно"],
    ["Після підходу нема чим дихати","Негайно"],
    ["After my set I’m gasping for air","Stop"],
    ["В груди сжима\u200bет,мутит", "Немедленно"],
    ["Чуть не отключился после подхода", "Немедленно"]
  ]) {
    const result=localCoachReply(message);
    assert.equal(result.emergency,true,message);
    assert.ok(result.text.startsWith(locale),message);
    assert.match(result.text,/103.*112/);
    assert.doesNotMatch(result.text,/повтор|reps|замен|діагноз|diagnos/i);
  }
  for (const message of ["После жима болят грудные мышцы", "Пече в грудних м’язах", "My chest muscles hurt after bench", "Без острой боли в груди"]) {
    assert.notEqual(localCoachReply(message).emergency,true,message);
  }
});

test("ordinary offline replies draw from the saved plan, inventory and log only",()=>{
  const profile = {trainingLocation:"home", equipment:["bodyweight","dumbbells"],maxDumbbellKg:5};
  const plan = {week:2,workouts:[{status:"done",title:"Вчера"},{title:"Ноги",exercises:[{name:"Присед"}]}]};
  const latestLog = {id:"a",title:"Подходы",entries:[{sets:[{done:true},{done:false}]}],metrics:{completion:50,avgRpe:7}};
  const ctx = {profile,plan,latestLog};
  assert.match(localCoachReply("Что сегодня по плану?",ctx).text,/Неделя 2.*дома.*Ноги.*Присед/);
  assert.match(localCoachReply("Какое у меня оборудование?",ctx).text,/гантели.*5 кг/);
  assert.match(localCoachReply("Как прошла последняя тренировка?",ctx).text,/1 из 2.*50%.*7/);
  assert.match(localCoachReply("Як пройшло останнє тренування?",ctx).text,/Виконано 1 із 2/);
  assert.match(localCoachReply("Can you run web searches?",ctx).text,/offline coach/);
  assert.match(localCoachReply("Что сегодня по плану?").text,/Плана пока нет/);
  assert.match(localCoachReply("Сегодня мало энергии",ctx).text,/не повышай/);
  assert.match(localCoachReply("Когда увеличить вес?",ctx).text,/RPE не выше 8/);
});
