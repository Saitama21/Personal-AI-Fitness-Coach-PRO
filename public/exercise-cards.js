export const exerciseMuscles = Object.freeze({chest:"Грудь", back:"Спина", shoulders:"Плечи", arms:"Руки", core:"Кор", glutes:"Ягодицы", legs:"Ноги"});
export const exerciseEquipment = Object.freeze({
  none:"Без инвентаря", dumbbells:"Гантели", barbell:"Штанга", cable:"Блочная станция", machine:"Тренажёр",
  band:"Эластичная лента", fixed_bar:"Закреплённая низкая перекладина", pullup_bar:"Турник",
  flat_bench:"Горизонтальная скамья", incline_bench:"Наклонная скамья", bench:"Устойчивая скамья",
  rack:"Стойки со страховочными упорами", step:"Степ-платформа", support:"Устойчивая опора",
  rope:"Канатная рукоять", neutral_handle:"Параллельная рукоять", wide_handle:"Широкая рукоять",
  lat_machine:"Тренажёр верхнего блока", back_extension_bench:"Скамья для гиперэкстензии",
  seated_leg_curl_machine:"Тренажёр сгибания ног сидя", leg_press_machine:"Тренажёр жима ногами",
  hip_abduction_machine:"Тренажёр отведения бёдер", chest_press_machine:"Тренажёр жима от груди",
  shoulder_press_machine:"Тренажёр жима плечами", chest_supported_row_machine:"Тренажёр тяги с упором грудью",
  pec_deck_machine:"Тренажёр «бабочка»", reverse_pec_deck_machine:"Тренажёр обратной разводки"
});
export const equipmentFacets = Object.freeze({
  none:"Без инвентаря", dumbbells:"Гантели", barbell:"Штанга", cable:"Блок", machine:"Тренажёры",
  band:"Лента", bench:"Скамья / опора", bar:"Перекладина"
});
export const exerciseLevels=Object.freeze({beginner:"Начальный",intermediate:"Средний",advanced:"Продвинутый"});
export const phases=Object.freeze({start:"Исходное положение", mid:"Промежуточная фаза",top:"Верхняя фаза",bottom:"Нижняя фаза",hold:"Удержание"});
export const coaches=Object.freeze({ivan:"Иван",diana:"Диана"});
export const exerciseFilters=()=>({query:"", muscle:"", equipment:"", difficulty:"", trainer:""});
const norm=value=>String(value ?? "").toLocaleLowerCase("ru-RU").replaceAll("ё","е");
export function findExerciseCards(cards, filters) {
 const words=norm(filters.query).trim().split(/\s+/u).filter(Boolean);
 return cards.filter(c=>{
   if(filters.muscle && ![c.primaryMuscle.group,...c.secondaryMuscles.map(m=>m.group)].includes(filters.muscle))return false;
   if(filters.equipment && !c.equipmentFacets.includes(filters.equipment))return false;
   if(filters.difficulty && c.difficulty!==filters.difficulty)return false;
   if(filters.trainer && c.trainerId!==filters.trainer)return false;
   const search=norm([c.name,c.legacyName,c.description,c.primaryMuscle.name,...c.secondaryMuscles.map(m=>m.name),
     ...c.equipmentOptions.flat().map(e=>exerciseEquipment[e]),coaches[c.trainerId]].join(" "));
   return words.every(w=>search.includes(w));
 });
}
