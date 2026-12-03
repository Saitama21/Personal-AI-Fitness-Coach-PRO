const freeWeights = new Set(["dumbbells", "barbell", "kettlebell", "double_kettlebell", "slam_ball"]);
const resistance = new Set(["band", "mini_band", "cable", "machine", "leg_extension_machine", "seated_calf_machine", "hip_adductor_machine"]);
const supports = new Set(["bodyweight", "bench", "rack", "pullup_bar", "parallel_bars", "fixed_bar", "stable_support", "chair", "wall", "mat", "stability_ball", "step", "suspension_trainer", "overhead_anchor"]);

const measuredResistance = new Set(["cable", "machine", "leg_extension_machine", "seated_calf_machine", "hip_adductor_machine"]);

const loadedCarries = new Set(["suitcase_carry", "farmer_walk"]);
const weightedCarry = (id, gear) => loadedCarries.has(id) && Array.isArray(gear) && gear.includes("dumbbells");

export function exerciseLoadFields(equipmentUsed, timed = false, exerciseId = null) {
  const gear = Array.isArray(equipmentUsed) ? equipmentUsed : [];
  const measured = !timed && gear.some(key => freeWeights.has(key) || measuredResistance.has(key));
  return { equipmentUsed:gear, unit:timed ? "сек." : measured ? "кг" : "повт.", loadMode:timed ? (weightedCarry(exerciseId, gear) ? "external" : "none") : measured ? "external" : "bodyweight" };
}

export function loggedWorkingLoad(entry) {
  const sets = entry?.sets;
  if (!Array.isArray(sets) || !sets.length || !sets.every(s => s.done === true && Number.isFinite(Number(s.weight)) && Number(s.weight) > 0)) return null;
  const first = Number(sets[0].weight);
  return sets.every(s => Number(s.weight) === first) ? first : null;
}

const timedMovement = new Set(["suitcase_carry", "stationary_bike", "farmer_walk", "treadmill_walk", "indoor_rowerg", "supported_march", "jump_rope_basic_bounce", "jumping_jack", "battle_rope_waves", "alternating_butt_kicks", "low_impact_step_jack", "standing_knee_raise_cross_tap", "low_impact_aerobic_v_step", "foam_roll_single_calf", "foam_roll_adductors"]);

export function recordedLoadKind(entry) {
  if (entry?.unit === "сек.") return timedMovement.has(entry.exerciseId || entry.id) ? "duration" : "time";
  const gear = entry?.equipmentUsed;
  if (Array.isArray(gear) && gear.length) {
    const adjustable = gear.some(k => resistance.has(k));
    const weighted = gear.some(k => freeWeights.has(k));
    if (adjustable && weighted) return "unknown";
    if (adjustable) return "resistance";
    if (weighted) return "weight";
    if (gear.every(k => supports.has(k))) return "bodyweight";
  }
  // Kilograms alone don't distinguish a dumbbell from a machine on an old log.
  if (entry?.unit === "кг" && ["fixed", "adjustable"].includes(entry.dumbbellMode)) return "weight";
  return "unknown";
}

export function recommendationEntries(analysis, log) {
  if (!log || analysis?.workoutId !== log.id || !Array.isArray(log.entries)) return [];
  return log.entries;
}

export function formatRecommendation(rec, entry) {
  const kind = recordedLoadKind(entry);
  let action = rec.action, note = rec.note;
  const increasing = rec.strategy === "increase_load" || rec.strategy === "increase_difficulty";
  const progress = increasing || rec.strategy === "add_reps";
  const measuredRpe = entry?.rpeRecorded === true && entry.rpe != null && entry.rpe !== ""
    && Number(entry.rpe) >= 1 && Number(entry.rpe) <= 10;
  const measuredSets = Array.isArray(entry?.sets) && entry.sets.length > 0
    && entry.sets.every(s => s.done === true && Number.isFinite(Number(s.reps)) && Number(s.reps) > 0);
  const carry = kind === "duration" && weightedCarry(entry.exerciseId || entry.id, entry.equipmentUsed);
  const requiresKg = carry || kind === "weight" || (kind === "resistance" && entry.unit === "кг");
  const workingLoad = requiresKg ? loggedWorkingLoad(entry) : null;
  const hasMeasure = measuredRpe && measuredSets && (!requiresKg || workingLoad !== null);
  const missing = kind === "unknown" ? "В записи не указан фактический инвентарь упражнения."
    : !measuredSets ? (kind === "time" || kind === "duration" ? "Запиши фактическое время во всех подходах." : "Запиши фактические повторения во всех подходах.")
    : !measuredRpe ? "Укажи фактический RPE упражнения."
    : requiresKg && workingLoad === null ? "Для рекомендации нужна одна подтверждённая нагрузка в кг во всех рабочих подходах."
    : "По этой записи нельзя уверенно советовать повышение нагрузки.";
  const neutral = { ...rec, action:"Недостаточно данных", note:missing, displayLoad:null, suggestsProgress:false };
  // Preserve the pain warning regardless of how exercise equipment was recorded.
  if (rec.strategy === "replace") return { ...rec, displayLoad:null, suggestsProgress:false };
  if (kind === "unknown" || (progress && !hasMeasure) || (requiresKg && !workingLoad && rec.strategy !== "reduce")) return neutral;

  const target = Number(rec.targetRange?.max);
  const min = Number(rec.targetRange?.min);
  if (kind === "bodyweight") {
    if (rec.strategy === "reduce") {
      action = "Снизить нагрузку";
      note = "Снизь усилие и оставь запас повторений. Не продолжай подход, если техника теряет устойчивость.";
    } else if (increasing) {
      action = "Усложнить упражнение";
      note = "Верхняя граница повторений достигнута. Следующий шаг — более сложный вариант с устойчивой техникой.";
    } else if (rec.strategy === "add_reps") {
      action = "Добавить повторения";
      note = `Сохрани текущий вариант упражнения. ${target > 0 ? "Цель — до " + target + " повт. в каждом подходе при том же усилии." : "Добавляй повторения плавно, без роста усилия."}`;
    } else if (rec.action === "Сохранить разгрузку") {
      note = "На разгрузочной неделе сохрани текущий вариант. Не компенсируй меньший объём подходами до отказа.";
    } else {
      action = "Закрепить текущий уровень";
      note = "Сохрани текущий вариант упражнения. Выполняй повторения плавно, с устойчивой техникой.";
      if (rec.action === "Закрепить" && min > 0) note += ` Сначала вернись к ${min} повт. в каждом подходе.`;
    }
  } else if (kind === "time") {
    if (rec.strategy === "reduce") {
      action = "Сократить время удержания";
      note = "Сократи удержание так, чтобы сохранять устойчивое положение тела до конца подхода.";
    } else if (progress) {
      action = "Увеличить время удержания";
      note = target > 0 && rec.strategy === "add_reps"
        ? `Постепенно доведи удержание до ${target} сек., не теряя устойчивого положения тела.`
        : "Увеличивай время удержания только пока положение тела остаётся устойчивым.";
    } else {
      if (rec.action !== "Сохранить разгрузку") action = "Закрепить время удержания";
      note = "Сохрани время удержания и устойчивое положение тела.";
      if (rec.action === "Закрепить" && min > 0) note += ` Не удлиняй удержание, пока не выполняешь ${min} сек. устойчиво во всех подходах.`;
    }
  } else if (kind === "duration") {
    if (rec.strategy === "reduce") {
      action = "Сократить время работы";
      note = "Сократи время работы и сохраняй контролируемый темп.";
    } else if (progress) {
      action = "Увеличить время работы";
      note = target > 0 && rec.strategy === "add_reps"
        ? `Постепенно доведи время работы до ${target} сек. без потери контроля.`
        : "Увеличивай время работы только при устойчивом темпе и технике.";
    } else {
      if (rec.action !== "Сохранить разгрузку") action = "Закрепить время работы";
      note = "Сохрани текущее время работы и контролируемый темп.";
    }
    if (carry && progress) note += " Оставь прежний вес гантели или гантелей; не увеличивай вес одновременно со временем.";
  } else if (kind === "resistance") {
    if (rec.strategy === "reduce") {
      action = "Снизить сопротивление";
      note = "Усилие слишком высокое. Снизь сопротивление так, чтобы сохранить технику и запас повторений.";
    } else if (increasing) {
      action = "Увеличить сопротивление";
      note = "Верхняя граница повторений достигнута. Используй небольшой доступный шаг сопротивления; если такого шага нет, оставь текущее.";
    } else if (rec.strategy === "add_reps") {
      note = `Сохрани сопротивление. ${target > 0 ? "Цель — до " + target + " повт. в каждом подходе при том же усилии." : "Добавляй повторения без роста усилия."}`;
    } else {
      if (rec.action !== "Сохранить разгрузку") action = "Сохранить сопротивление";
      note = rec.action === "Сохранить разгрузку"
        ? "На разгрузочной неделе не увеличивай сопротивление и не работай до отказа."
        : "Сохрани сопротивление и улучши стабильность повторений.";
      if (rec.action === "Закрепить" && min > 0) note += ` Сначала вернись к ${min} повт. в каждом подходе.`;
    }
  } else if (rec.strategy === "maintain" && rec.action === "Оставить вес" && !(Number(rec.nextWeight) > 0)) {
    return neutral;
  } else if (rec.strategy === "reduce" && Number(rec.nextWeight) > 0) {
    action = "Снизить рабочий вес";
  }
  const displayLoad = requiresKg && workingLoad && rec.unit === "кг" && Number(rec.nextWeight) > 0
    && (rec.strategy !== "reduce" || Number(rec.nextWeight) < workingLoad)
    ? `${new Intl.NumberFormat("ru-RU", {maximumFractionDigits:2}).format(rec.nextWeight)} кг` : null;
  return { ...rec, action, note, displayLoad, suggestsProgress:progress };
}

export function formatWorkoutAdvice(analysis, log) {
  const entries = recommendationEntries(analysis, log);
  // Match repeated exercise IDs in the same order in which the engine recorded them.
  const remaining = entries.filter(entry => analysis.metrics?.completion === 100 && log.status !== "incomplete"
    || Number(entry.pain || 0) >= 5 || entry.painFlag);
  const recommendations = (analysis.recommendations || []).map(rec => {
    const index = remaining.findIndex(entry => entry.exerciseId === rec.exerciseId);
    return formatRecommendation(rec, index < 0 ? null : remaining.splice(index, 1)[0]);
  });
  let {headline, summary} = analysis;
  if (analysis.state === "maintain") {
    summary = "Сохраняем текущий уровень. Ориентир для каждого упражнения указан ниже.";
  } else if (analysis.state === "progress" || analysis.state === "reps") {
    if (recommendations.some(rec => rec.suggestsProgress)) {
      headline = "Следующий шаг по упражнениям";
      summary = "Что изменить, зависит от выполненного упражнения. Смотри рекомендации к отдельным упражнениям.";
    } else {
      headline = "Недостаточно данных";
      summary = "По этой тренировке нельзя уверенно советовать повышение нагрузки. Ниже указано, каких данных не хватает.";
    }
  }
  return {headline, summary, recommendations};
}

export function sameRecordedLoad(a, b) {
  const kind = recordedLoadKind(a);
  if (kind === "unknown" || kind !== recordedLoadKind(b)) return false;
  const carryA=weightedCarry(a.exerciseId || a.id,a.equipmentUsed),carryB=weightedCarry(b.exerciseId || b.id,b.equipmentUsed);
  if (kind === "duration" && (carryA || carryB)) return carryA && carryB;
  if (kind === "time" || kind === "duration" || kind === "bodyweight") return true;
  return JSON.stringify([...(a.equipmentUsed || [])].sort()) === JSON.stringify([...(b.equipmentUsed || [])].sort());
}
