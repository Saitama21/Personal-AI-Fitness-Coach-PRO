export const equipmentNames = {bodyweight:"Собственный вес",dumbbells:"Гантели",barbell:"Штанга",cable:"Блочный тренажёр",machine:"Тренажёры",bench:"Скамья",rack:"Стойка",pullup_bar:"Турник",kettlebell:"Гиря",double_kettlebell:"Две одинаковые гири",band:"Эспандер / длинная лента",band_anchor:"Надёжное крепление для ленты",band_high_anchor:"Верхнее крепление для ленты",mini_band:"Мини-лента",parallel_bars:"Параллельные брусья",suspension_trainer:"Подвесные петли с креплением",slam_ball:"Слэмбол",stability_ball:"Фитбол",foam_roller:"Массажный ролик",step:"Устойчивая степ-платформа",stable_support:"Устойчивая опора",chair:"Устойчивый стул",fixed_bar:"Закреплённая низкая перекладина",wall:"Свободная стена",leg_extension_machine:"Тренажёр разгибания ног",seated_calf_machine:"Тренажёр икр сидя",hip_adductor_machine:"Тренажёр сведения бёдер",mat:"Коврик",doorframe:"Прочный дверной проём",upright_cycle:"Велотренажёр",treadmill:"Дорожка",rowing_ergometer:"Гребной тренажёр",jump_rope:"Скакалка",battle_rope:"Канат",low_anchor:"Нижнее крепление",impact_safe_floor:"Пол для бросков"};
export const sexNames = {unspecified:"Не указывать",female:"Женский",male:"Мужской"};

export const dumbbellModes={unspecified:"Тип не указан",fixed:"Фиксированный вес",adjustable:"Регулируемые"};
export function inventoryDumbbells(equipment,mode,input){
  if(!equipment.includes("dumbbells"))return {dumbbellMode:null,maxDumbbellKg:null};
  const raw=String(input??"").trim().replace(",",".");
  const weight=raw===""?null:Number(raw);
  const kind=["fixed","adjustable"].includes(mode)?mode:null;
  if((kind&&!weight)||(weight!==null&&(!Number.isFinite(weight)||weight<=0||weight>80)))throw Error("Укажи вес одной гантели от 0,25 до 80 кг.");
  if(weight!==null&&weight<0.25)throw Error("Минимальный вводимый вес гантели — 0,25 кг.");
  return {dumbbellMode:kind,maxDumbbellKg:weight};
}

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
  const dumbbells=inventoryDumbbells(equipment,fields.dumbbellMode??previous.dumbbellMode,fields.maxDumbbellKg??previous.maxDumbbellKg);
  return {...previous,...dumbbells,name,sex:fields.sex,age,height,weight,trainingDays,daysPerWeek,duration,trainingLocation:location,level,goal,focus,equipment};
}
