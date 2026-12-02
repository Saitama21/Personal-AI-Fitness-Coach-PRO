export const equipmentNames = {bodyweight:"Собственный вес",dumbbells:"Гантели",barbell:"Штанга",cable:"Блочный тренажёр",machine:"Тренажёры",bench:"Скамья",rack:"Стойка",pullup_bar:"Турник"};
export const sexNames = {unspecified:"Не указывать",female:"Женский",male:"Мужской"};

export function checkedProfileEdit(previous, fields) {
  const name=String(fields.name||"").trim();
  const age=Number(fields.age), height=Number(String(fields.height).replace(",",".")), weight=Number(String(fields.weight).replace(",","."));
  const daysPerWeek=Number(fields.daysPerWeek),duration=Number(fields.duration);
  const trainingDays=[...new Set(fields.trainingDays.map(Number))].sort((a,b)=>a-b);
  const location=fields.trainingLocation,level=fields.level,goal=fields.goal,focus=fields.focus;
  if (!name || !Object.hasOwn(sexNames,fields.sex) || !Number.isInteger(age) || age<14 || age>90 ||
    !Number.isFinite(height) || height<120 || height>230 || !Number.isFinite(weight) || weight<30 || weight>300) throw Error("Проверь имя, пол, возраст, рост и вес.");
  if (!Number.isInteger(daysPerWeek)||daysPerWeek<2||daysPerWeek>5||trainingDays.length!==daysPerWeek||trainingDays.some(n=>!Number.isInteger(n)||n<0||n>6)) throw Error("Отметь ровно столько дней, сколько запланировано в неделю.");
  if (![30,45,60].includes(duration)||!["home","gym","mixed"].includes(location)||!["beginner","intermediate","advanced"].includes(level)
    ||!["strength","muscle","fat_loss","endurance","functional","posture","return","wellness"].includes(goal)
    ||!["balanced","glutes","upper","posture"].includes(focus)) throw Error("Проверь режим, расписание и цель.");
  const equipment=[...new Set(["bodyweight",...fields.equipment.filter(k=>Object.hasOwn(equipmentNames,k)),...(previous.equipment||[]).filter(k=>!Object.hasOwn(equipmentNames,k))])];
  return {...previous,name,sex:fields.sex,age,height,weight,trainingDays,daysPerWeek,duration,trainingLocation:location,level,goal,focus,equipment};
}
