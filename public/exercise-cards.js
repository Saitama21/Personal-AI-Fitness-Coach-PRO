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
  pec_deck_machine:"Тренажёр «бабочка»", reverse_pec_deck_machine:"Тренажёр обратной разводки",
  kettlebell:"Гиря", double_kettlebell:"Две гири", upright_cycle:"Велотренажёр", treadmill:"Беговая дорожка",
  rowing_ergometer:"Гребной тренажёр", wall:"Стена", stable_support:"Устойчивая опора рядом", chair:"Устойчивый стул",
  doorframe:"Прочный дверной проём", safety_collars:"Замки для штанги", mini_band:"Кольцевая мини-лента",
  leg_extension_machine:"Тренажёр разгибания ног", seated_calf_machine:"Тренажёр подъёма на носки сидя",
  hip_adductor_machine:"Тренажёр сведения бёдер", jump_rope:"Скакалка", battle_rope:"Тренировочный канат",
  low_anchor:"Подходящее нижнее крепление", suspension_trainer:"Подвесные петли", overhead_anchor:"Верхнее крепление петель",
  parallel_bars:"Брусья", stability_ball:"Фитбол", foam_roller:"Массажный ролик", mat:"Коврик", slam_ball:"Слэмбол", impact_safe_floor:"Пол, рассчитанный на броски",
  band_anchor:"Надёжный фиксатор ленты на уровне корпуса", band_high_anchor:"Надёжный верхний фиксатор ленты"
});
export const equipmentFacets = Object.freeze({
  none:"Без инвентаря", dumbbells:"Гантели", barbell:"Штанга", cable:"Блок", machine:"Тренажёры",
  band:"Лента", bench:"Скамья / опора", bar:"Перекладина", kettlebell:"Гиря", cardio:"Кардиоинвентарь",
  bars:"Брусья", suspension:"Подвесные петли", functional:"Функциональный инвентарь"
});
export const exerciseLevels=Object.freeze({beginner:"Начальный",intermediate:"Средний",advanced:"Продвинутый"});
export const phases=Object.freeze({start:"Исходное положение", mid:"Промежуточная фаза",top:"Верхняя фаза",bottom:"Нижняя фаза",end:"Конечная фаза",hold:"Удержание"});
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

// Archived workout covers are eligible only when the exercise, trainer and review state match.
export function resolveExercisePhoto(cards, workouts, id, trainerId = null, preferred = null, variant = null) {
 const card = cards.find(row=>row.id===id);
 if(!id)return null;
 const normalized = (cover,trainer,phase=null) => cover?.src && /^\/assets\/(?:(?:exercise-photos|workouts|workout-pilots)\/[a-z0-9_-]+|exercise-expansion\/\d{3}\/[a-z0-9_-]+|exercise-expansion\/release-pulls\/[a-z0-9_-]+)\.webp$/.test(cover.src)
  ? {...cover,trainerId:trainer,phase,width:cover.width || 1200,height:cover.height || 800}:null;
 const loadMode = typeof variant==="string"?variant:variant?.loadMode;
 if(loadMode==="bodyweight" && card?.illustrationVariants?.bodyweight){
   const art=card.illustrationVariants.bodyweight;
   // A requested no-load picture must not fall back to a weighted archive cover.
   return !trainerId || trainerId===art.trainerId ? normalized(art,art.trainerId,art.phase) : null;
 }
 if(preferred && !preferred.batch && !preferred.visualReview && preferred.cover?.exerciseId===id && preferred.trainerId===trainerId) {
   const photo=normalized(preferred.cover,trainerId);
   if(photo)return photo;
 }
 if(card?.illustration && (!trainerId || card.trainerId===trainerId)){
   const photo = normalized(card.illustration,card.trainerId,card.illustration.phase);
   if(photo)return photo;
 }
 if(!trainerId)return null;
 const source = workouts.find(w=>!w.batch && !w.visualReview && w.trainerId===trainerId && w.cover?.exerciseId===id);
 return source ? normalized(source.cover,trainerId):null;
}

export function resolveWorkoutPhoto(cards, workouts, workout) {
 if(!workout)return null;
 if(workout.visualReview)return resolveExercisePhoto(cards,workouts,workout.cover?.exerciseId,workout.trainerId);
 // Display-only artwork must never replace an exercise technique photo.
 const cover = workout.displayCover ?? workout.cover;
 if (workout.batch >= 2 && cover?.origin === "workout-cover-reuses-reviewed-technique") {
   const hero = cards.find(card => card.id === cover.exerciseId);
   const art = hero?.illustration;
   const thumb = art?.thumb ?? `/assets/workouts/${workout.id}-thumb.webp`;
   const inMain = workout.exercises?.some(step => step.exerciseId === cover.exerciseId && step.phase === "main");
   return inMain && hero?.status === "ready" && hero.trainerId === workout.trainerId &&
     art?.src && cover.src === art.src && cover.source === art.src && cover.thumb === thumb
     ? {...cover,trainerId:workout.trainerId}:null;
 }
 return cover?.src && /^\/assets\/workout(?:s|-pilots)\/[a-z0-9-]+\.webp$/.test(cover.src)
  ? {...cover,trainerId:workout.trainerId}:null;
}

export function removeRetiredVisuals(value) {
 if(!value || typeof value!=="object")return value;
 for(const [key,item] of Object.entries(value)) {
   if((key==="visual"||key==="src") && typeof item==="string" && /\/assets\/exercises(?:\/|%2f)/i.test(item)) {
     value[key]=null;
     if(key==="visual")value.visualReady=false;
   }else if(item && typeof item==="object") removeRetiredVisuals(item);
 }
 return value;
}
