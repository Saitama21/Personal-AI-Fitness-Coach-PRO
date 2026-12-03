import { exerciseEquipment } from "./exercise-cards.js?v=catalog-preview-2-dev-2";
import { exerciseLoadFields } from "./engine/recommendation-copy.js";

function catalogExerciseEquipment(card, meta) {
  const keyMap = {
    flat_bench:"bench", incline_bench:"bench", adjustable_bench:"bench", back_extension_bench:"bench",
    lat_pulldown_machine:"cable", dual_cable_station:"cable",
    chest_press_machine:"machine", chest_supported_row_machine:"machine", hip_abduction_machine:"machine",
    leg_press_machine:"machine", pec_deck_machine:"machine", reverse_pec_deck_machine:"machine",
    seated_leg_curl_machine:"machine", shoulder_press_machine:"machine",
    secure_low_bar:"fixed_bar", step_platform:"step"
  };
  const available = new Set(["bodyweight", ...card.equipment.map(k=>keyMap[k] || k)]);
  if (Array.isArray(card.explicitEquipment)) {
    const declared=card.explicitEquipment;
    if (!(meta.requiredEquipmentOptions||[]).some(option=>option.length===declared.length&&option.every(k=>declared.includes(k))) ||
       !declared.every(k=>available.has(k))) throw Error("Несовместимый инвентарь: "+meta.id);
    return declared;
  }
  if (available.has("bench")) available.add("stable_support");
  if (available.has("band") && available.has("cable")) available.add("band_anchor");
  if (meta.id === "back_extension" && card.equipment.includes("back_extension_bench")) return ["bench"];
  if (meta.id === "underhand_pulldown" && available.has("cable")) return ["cable"];
  if (meta.id === "inverted_row" && available.has("fixed_bar")) return ["fixed_bar"];
  const options = meta.requiredEquipmentOptions || [];
  const intended = options.filter(option=>option.every(key=>available.has(key)));
  // Prefer the exercise's declared loaded variant when the card supplies that equipment.
  return intended.find(option=>exerciseLoadFields(option).loadMode==="external") || intended[0] || [];
}
export const trainers = { diana: 'Диана', ivan: 'Иван' };
export const levels = { beginner: 'Начальный', intermediate: 'Средний', advanced: 'Продвинутый' };
export const equipmentLabels = {
  ...exerciseEquipment,
  mat: 'Коврик', band: 'Резинка', dumbbells: 'Гантели', barbell: 'Штанга', bench: 'Скамья',
  incline_bench: 'Наклонная скамья', flat_bench: 'Горизонтальная скамья', adjustable_bench: 'Регулируемая скамья',
  stable_support: 'Устойчивая опора', cable: 'Блок', rope_attachment: 'Канатная рукоять',
  rack: 'Силовая рама', lat_pulldown_machine: 'Верхний блок', pec_deck_machine: 'Пек-дек',
  seated_leg_curl_machine: 'Сгибание ног сидя', hip_abduction_machine: 'Разведение бёдер',
  chest_press_machine: 'Тренажёр для жима', dual_cable_station: 'Кроссовер', pullup_bar: 'Турник',
  leg_press_machine: 'Тренажёр для жима ногами', step_platform: 'Степ-платформа',
  back_extension_bench: 'Скамья для гиперэкстензии', reverse_pec_deck_machine: 'Обратный пек-дек',
  shoulder_press_machine: 'Тренажёр для жима плечами', chest_supported_row_machine: 'Тяга с упором',
  secure_low_bar: 'Закреплённая низкая перекладина'
};
export const muscles = {
  chest: ['Грудь', /груд/iu], back: ['Спина', /спин|широчай|ромбовид|трапец/iu],
  legs: ['Ноги', /бедр|квадриц|икронож/iu], shoulders: ['Плечи', /дельт/iu],
  arms: ['Руки', /бицепс(?! бедра)|трицепс|предплеч/iu], core: ['Кор', /кор\b|кора|живота|^Кор$/iu], glutes: ['Ягодицы', /ягод/iu]
};
export const equipFilters = {
  dumbbells: ['Гантели', key => key === 'dumbbells'], barbell: ['Штанга', key => key === 'barbell'],
  machine: ['Тренажёры', key => key.includes('machine') || key === 'dual_cable_station'],
  cable: ['Блок', key => /cable|pulldown/u.test(key)], band: ['Резинка', key => key === 'band'],
  cardio: ['Кардио', key => /^(upright_cycle|treadmill|rowing_ergometer|jump_rope)$/.test(key)],
  kettlebell: ['Гири', key => /kettlebell/.test(key)],
  suspension: ['Петли', key => key === 'suspension_trainer'],
  foam_roller: ['Массажный ролик', key => key === 'foam_roller'],
  bodyweight: ['Свой вес', key => /^(mat|stable_support|bench|flat_bench|step_platform|pullup_bar|secure_low_bar|chair|wall|doorframe)$/.test(key)]
};
export const defaultFilters = () => ({ trainer: '', muscle: '', difficulty: '', equipment: '', query: '', mode: '' });
const normalize = value => String(value ?? '').toLocaleLowerCase('ru-RU').replaceAll('ё', 'е').trim();
export function catalogMatchesProfile(card, profile, library) {
  if (!profile) return false;
  const place=profile.trainingLocation;
  if (place==="home" && card.location==="gym") return false;
  if (place==="gym" && card.location?.startsWith("home-")) return false;
  const capacity=new Set(["bodyweight", ...(profile.equipment||[])]);
  if(capacity.has("suspension_trainer"))capacity.add("overhead_anchor"); // selector explicitly says with anchor
  if (!card.batch || !card.equipment.every(k=>capacity.has(k))) return false;
  try {
    return catalogWorkout(card,library).exercises.every(e=>e.equipmentUsed.length&&e.equipmentUsed.every(k=>capacity.has(k)));
  } catch { return false; }
}
export const workoutFocusLabel = card => card.focusLabel || card.muscleGroups[0] || "";
const mainSteps = card => card.focusLabel ? card.exercises.filter(step => step.phase === "main") : card.exercises;
export function filterCatalog(cards, filters, library) {
  const query = normalize(filters.query).split(/\s+/u).filter(Boolean);
  return cards.filter(card => {
    if (filters.mode === "compatible" && !catalogMatchesProfile(card, filters.profile, library)) return false;
    if (filters.exerciseId && !card.exercises.some(e=>e.exerciseId===filters.exerciseId)) return false;
    if (filters.trainer && card.trainerId !== filters.trainer) return false;
    if (filters.difficulty && card.difficulty !== filters.difficulty) return false;
    if (filters.muscle && !card.muscleGroups.some(name => muscles[filters.muscle]?.[1].test(name))) return false;
    if (filters.equipment === 'bodyweight' && !card.equipment.every(equipFilters.bodyweight[1])) return false;
    if (filters.equipment && filters.equipment !== 'bodyweight' && !card.equipment.some(equipFilters[filters.equipment][1])) return false;
    if (filters.mode === 'strength' && !mainSteps(card).some(e => library.get(e.exerciseId)?.unit === 'кг')) return false;
    if (filters.mode === 'bodyweight' && !card.equipment.every(equipFilters.bodyweight[1])) return false;
    if (filters.mode === 'saved' && !filters.saved?.includes(card.id)) return false;
    const text = normalize([card.title, card.description, card.goal, card.structure, card.trainerName, levels[card.difficulty], workoutFocusLabel(card), ...card.muscleGroups,
      ...card.equipment.map(key => equipmentLabels[key] || key), ...mainSteps(card).map(e => library.get(e.exerciseId)?.name)].join(' '));
    return query.every(word => text.includes(word));
  });
}
export function catalogWorkout(card, library) {
  return {
    id: card.id, catalogId: card.id, title: card.title, dayName: 'Каталог', duration: card.durationMinutes, focus: card.focusLabel || card.muscleGroups.join(', '),
    cover: card.cover, trainerId: card.trainerId, muscleGroups: card.muscleGroups,
    exercises: card.exercises.map(item => {
      const meta = library.get(item.exerciseId);
      if (!meta) throw new Error('Не найдено упражнение: ' + item.exerciseId);
      const timed = item.holdSecondsMin != null;
      const min = item.holdSecondsMin ?? item.repsMin;
      const max = item.holdSecondsMax ?? item.repsMax ?? min;
      const load = exerciseLoadFields(catalogExerciseEquipment(item.equipmentUsed?{...card,explicitEquipment:item.equipmentUsed}:card, meta), timed, item.exerciseId);
      return {
        ...meta, ...load, sets: item.sets, rest: item.restSeconds, perSide: item.perSide,
        target: (min === max ? String(min) : min + '–' + max) + (timed ? ' сек.' : ' повт.') + (item.perSide ? ' на сторону' : ''),
        repRange: { min, max }, rpeTarget: item.rpeTarget ?? 7
      };
    })
  };
}
