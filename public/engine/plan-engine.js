import { exerciseLoadFields, loggedWorkingLoad } from "./recommendation-copy.js";
let exercises = Object.create(null);
// Both server and browser use the checked-in catalogue; browser seeds it from the cached JSON.
export function setExerciseCatalog(items) {
  exercises = Object.fromEntries(items.map(e=>[e.id,e]));
}
import {
  CYCLE_WEEKS,
  GOALS,
  PLAN_REVISION,
  SESSION_LIBRARY,
  WEEK_RULES,
  selectProgramScheme
} from "./program-rules.js";

const DAY_NAMES = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const LEVEL_RANK = { beginner: 1, intermediate: 2, advanced: 3 };
export const GYM_EQUIPMENT = ["bodyweight", "dumbbells", "barbell", "cable", "machine", "bench", "rack", "pullup_bar", "stable_support", "step", "fixed_bar"];
export const PLAN_EQUIPMENT = Object.freeze([...GYM_EQUIPMENT,"band","band_anchor","band_high_anchor","mini_band","kettlebell","double_kettlebell","parallel_bars","chair","wall","leg_extension_machine","seated_calf_machine","hip_adductor_machine","suspension_trainer","slam_ball","mat"]);
const EQUIPMENT_SET = new Set(PLAN_EQUIPMENT);
const LOAD_EQUIPMENT = new Set(["dumbbells","barbell","cable","machine","leg_extension_machine","seated_calf_machine","hip_adductor_machine","kettlebell","double_kettlebell","slam_ball"]);
const LOAD_MODES = new Set(["fixed", "adjustable"]);
const EQUIPMENT_EXTRAS = {
  incline_pushup:"stable_support", step_up:"step", decline_pushup:"stable_support",
  dumbbell_row:"bench", hip_thrust:"bench", triceps_kickback:"stable_support"
};
const PULL_PATTERNS = new Set(["horizontal_pull", "vertical_pull"]);
const PROFILE_DURATIONS = [30,45,60];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function hashUnit(value) {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function normalizeEquipment(profile = {}) {
  const selected = new Set(Array.isArray(profile.equipment) ? profile.equipment.filter((item)=>EQUIPMENT_SET.has(item)) : []);
  if (Array.isArray(profile.equipment) && profile.equipment.includes("gym")) {
    for (const item of GYM_EQUIPMENT) selected.add(item);
  }
  selected.add("bodyweight");
  if (selected.has("bench")) selected.add("stable_support");
  if (!selected.has("band")) { selected.delete("band_anchor"); selected.delete("band_high_anchor"); }
  if (selected.has("double_kettlebell")) selected.add("kettlebell");
  return selected;
}

function parsedKg(value) {
  if (value == null || value === "") return null;
  const kg = Number(String(value).trim().replace(",","."));
  return Number.isFinite(kg) && kg > 0 && kg <= 80 ? kg : null;
}

export function normalizePlanProfile(profile = {}) {
  profile = profile && typeof profile === "object" && !Array.isArray(profile) ? profile : {};
  const equipment = Array.from(normalizeEquipment(profile));
  const duration = Number(profile.duration);
  const daysPerWeek = clamp(Math.trunc(Number(profile.daysPerWeek) || 3),2,5);
  const next = {
    ...profile,
    goal: Object.hasOwn(GOALS,profile.goal) ? profile.goal : "wellness",
    level: Object.hasOwn(LEVEL_RANK,profile.level) ? profile.level : "beginner",
    focus: ["balanced","glutes","upper","posture"].includes(profile.focus) ? profile.focus : "balanced",
    trainingLocation: ["home","gym","mixed"].includes(profile.trainingLocation) ? profile.trainingLocation :
      (Array.isArray(profile.equipment) && profile.equipment.includes("gym") ? "gym" : "home"),
    equipment,
    duration: PROFILE_DURATIONS.includes(duration) ? duration : 45,
    daysPerWeek,
    trainingDays: normalizeTrainingDays(profile,daysPerWeek),
    dumbbellMode: equipment.includes("dumbbells") && LOAD_MODES.has(profile.dumbbellMode) ? profile.dumbbellMode : null,
    maxDumbbellKg: equipment.includes("dumbbells") ? parsedKg(profile.maxDumbbellKg) : null
  };
  return next;
}

export function validatePlanProfile(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return ["Заполни профиль тренировки."];
  const errors = [];
  if (!Number.isInteger(Number(profile.age)) || profile.age < 14 || profile.age > 90) errors.push("Возраст должен быть от 14 до 90 лет.");
  if (!Number.isFinite(Number(profile.height)) || profile.height < 120 || profile.height > 230) errors.push("Рост должен быть от 120 до 230 см.");
  if (!Number.isFinite(Number(profile.weight)) || profile.weight < 30 || profile.weight > 300) errors.push("Вес должен быть от 30 до 300 кг.");
  if (!Object.hasOwn(GOALS,profile.goal)) errors.push("Выбери цель.");
  if (profile.level != null && !Object.hasOwn(LEVEL_RANK,profile.level)) errors.push("Выбери уровень подготовки.");
  if (profile.daysPerWeek != null && ![2,3,4,5].includes(Number(profile.daysPerWeek))) errors.push("Выбери от 2 до 5 занятий в неделю.");
  if (profile.duration != null && !PROFILE_DURATIONS.includes(Number(profile.duration))) errors.push("Выбери длительность: 30, 45 или 60 минут.");
  if (profile.trainingDays != null) {
    const days = Array.isArray(profile.trainingDays) ? profile.trainingDays.map((day)=>day === "" || day == null ? NaN : Number(day)) : [];
    if (days.length !== normalizePlanProfile(profile).daysPerWeek || new Set(days).size !== days.length ||
      days.some((day)=>!Number.isInteger(day)||day<0||day>6)) errors.push("Выбери точное число разных дней недели.");
  }
  if (normalizeEquipment(profile).has("dumbbells") && profile.dumbbellMode && (!LOAD_MODES.has(profile.dumbbellMode) || parsedKg(profile.maxDumbbellKg) === null)) {
    errors.push("Укажи вес фиксированной гантели или верхний предел разборной: больше 0 и до 80 кг на одну гантель.");
  }
  return errors;
}

function actualEquipmentOptions(exercise) {
  if (exercise?.id==="inverted_row") return [["fixed_bar"]];
  const options = Array.isArray(exercise?.requiredEquipmentOptions) ? exercise.requiredEquipmentOptions : [];
  const extra = EQUIPMENT_EXTRAS[exercise?.id];
  return options.filter(option=>Array.isArray(option) && option.length)
    .map(option=>extra && !option.includes(extra) ? [...option,extra] : option);
}

function compatibleEquipmentOptions(exercise, profile = {}) {
  const available = normalizeEquipment(profile);
  const fixedKg=profile.dumbbellMode==="fixed" ? parsedKg(profile.maxDumbbellKg) : null;
  return actualEquipmentOptions(exercise).filter((option) => option.every((required) => available.has(required)) &&
    // A single heavy fixed load cannot stand in for a lighter starting weight.
    // Extra bound avoids treating rough starter estimates as an exact limit.
    (!option.includes("dumbbells") || fixedKg===null || exercise.unit!=="кг" ||
      fixedKg<=Math.max(5,estimateStartingLoad(profile,exercise,option)*2)));
}

export function canPerformExercise(exercise, profile = {}) {
  if (!exercise?.productionReady) return false;
  return compatibleEquipmentOptions(exercise, profile).length > 0;
}

export function resolveExerciseEquipment(exercise, profile = {}) {
  const options = compatibleEquipmentOptions(exercise,profile);
  // Prefer a real non-dumbbell load when dumbbells are not the only available load.
  // Fixed dumbbells should not silently substitute a selected machine or adjustable bar.
  return options.find((items)=>items.some((item)=>LOAD_EQUIPMENT.has(item)) && !items.includes("dumbbells"))
    || options.find((items)=>items.some((item)=>LOAD_EQUIPMENT.has(item)))
    || options[0] || [];
}

export function constrainPrescriptionLoad(exercise, value) {
  const candidate = Number(value);
  if (exercise?.unit !== "кг" || exercise?.loadMode === "bodyweight") return 0;
  const kg = parsedKg(exercise?.maxDumbbellKg);
  if (exercise?.dumbbellMode === "fixed" && kg !== null) return kg;
  if (!Number.isFinite(candidate)||candidate<=0) return 0;
  return kg===null ? candidate : Math.max(0,Math.min(kg,candidate));
}

function levelAllows(exercise, level) {
  const userRank = LEVEL_RANK[level] || 1;
  const exerciseRank = LEVEL_RANK[exercise.difficulty] || 1;
  return exerciseRank <= userRank;
}

function focusScore(exercise, focus) {
  const groups = exercise.muscleGroups || [];
  if (focus === "glutes" && groups.some((item) => item.includes("Ягод"))) return 10;
  if (focus === "upper" && groups.some((item) => ["Грудные", "Широчайшие", "Ромбовидные", "Средняя дельта", "Задняя дельта", "Трицепс", "Бицепс"].includes(item))) return 8;
  if (focus === "posture" && ["horizontal_pull", "vertical_pull", "scapular_pull", "horizontal_abduction"].includes(exercise.movementPattern)) return 12;
  return 0;
}

function roleScore(exercise, role) {
  if (role === "primary" && exercise.exerciseType === "compound") return 16;
  if (role === "secondary" && ["compound", "accessory"].includes(exercise.exerciseType)) return 10;
  if (role === "accessory" && ["isolation", "accessory", "core"].includes(exercise.exerciseType)) return 12;
  if (role === "core" && exercise.exerciseType === "core") return 20;
  return 0;
}

function scoreCandidate(exercise, slot, context) {
  const patternIndex = slot.patterns.indexOf(exercise.movementPattern);
  const patternScore = patternIndex >= 0 ? 70 - patternIndex * 8 : 0;
  const muscleScore = (slot.targets || []).reduce((score, target) => {
    const matches = exercise.primaryMuscle === target || (exercise.muscleGroups || []).includes(target);
    return score + (matches ? 9 : 0);
  }, 0);
  const reusePenalty = (context.usedInWeek.get(exercise.id) || 0) * 18;
  // Visual readiness is a ranking preference, not a physiology constraint.
  // A valid exercise may still be prescribed with an explicit placeholder when
  // its media pack is quarantined, but ready visuals win when mechanics match.
  const visualReadyBonus = exercise.visualReady ? 22 : 0;
  const seed = `${context.cycleNumber}:${context.variationBlock}:${context.sessionIndex}:${context.slotIndex}:${exercise.id}`;
  return patternScore + muscleScore + roleScore(exercise, slot.role) + focusScore(exercise, context.profile.focus) + visualReadyBonus - reusePenalty + hashUnit(seed) * 5;
}

function chooseExercise(slot, context, selectedIds) {
  // Pattern and actual equipment are hard constraints, never inferred from the
  // muscle or training location name.
  let best=null,bestScore=-Infinity;
  for (const pattern of slot.patterns) for (const exercise of context.poolByPattern.get(pattern) || []) {
    if(selectedIds.has(exercise.id)) continue;
    const score=scoreCandidate(exercise,slot,context);
    if(score>bestScore || score===bestScore && exercise.id.localeCompare(best.id)<0) {best=exercise;bestScore=score;}
  }
  return best;
}

export function isCompatibleReplacementUnit(current,candidate) {
  const timed = unit => unit === "сек." || unit === "сек";
  return Boolean(current&&candidate)&&timed(current)===timed(candidate);
}

export function findExerciseAlternatives({ exerciseId, profile = {}, excludeIds = [], limit = 6 } = {}) {
  const current = exercises[exerciseId];
  if (!current?.productionReady) return [];

  const excluded = new Set([exerciseId, ...(Array.isArray(excludeIds) ? excludeIds : [])]);
  const currentGroups = new Set(current.muscleGroups || []);
  const currentRank = LEVEL_RANK[current.difficulty] || 1;

  return Object.values(exercises)
    .filter((candidate) => (
      !excluded.has(candidate.id)
      && candidate.productionReady
      && candidate.movementPattern === current.movementPattern
      && isCompatibleReplacementUnit(current.unit,candidate.unit)
      && canPerformExercise(candidate, profile)
      && levelAllows(candidate, profile.level || "beginner")
    ))
    .map((candidate) => {
      const overlap = (candidate.muscleGroups || []).filter((muscle) => currentGroups.has(muscle)).length;
      const candidateRank = LEVEL_RANK[candidate.difficulty] || 1;
      const score =
        (candidate.primaryMuscle === current.primaryMuscle ? 40 : 0)
        + overlap * 9
        + (candidate.exerciseType === current.exerciseType ? 16 : 0)
        + (candidate.laterality === current.laterality ? 8 : 0)
        + (candidate.visualReady ? 8 : 0)
        - Math.abs(candidateRank - currentRank) * 5;
      return { candidate, score, overlap };
    })
    .sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id))
    .slice(0, clamp(Number(limit) || 6, 1, 8))
    .map(({ candidate, overlap }) => ({
      id: candidate.id,
      name: candidate.name,
      muscle: candidate.muscle,
      primaryMuscle: candidate.primaryMuscle,
      movementPattern: candidate.movementPattern,
      exerciseType: candidate.exerciseType,
      laterality: candidate.laterality,
      difficulty: candidate.difficulty,
      unit: candidate.unit,
      rest: candidate.rest,
      visual: candidate.visual || null,
      visualReady: Boolean(candidate.visualReady && candidate.visual),
      muscleOverlap: overlap,
      reason: overlap > 0
        ? "Та же механика движения и близкая мышечная задача"
        : "Та же механика движения и совместимое оборудование"
    }));
}

function baseSets(level, goal, role) {
  const primary = level === "advanced" ? 4 : level === "intermediate" ? 3 : 2;
  let sets = role === "primary" ? primary : Math.max(2, primary - 1);
  if (goal === "strength" && role === "primary") sets += 1;
  if (goal === "return") sets = Math.min(sets, 2);
  return clamp(sets, 2, 5);
}

function allocateSetBudget(chosen, level, goal, weekRule) {
  const base = chosen.map(({ slot }) => baseSets(level, goal, slot.role));
  const totalBase = base.reduce((sum, value) => sum + value, 0);
  if (!totalBase) return [];

  // Volume is prescribed at the workout level, then distributed across exercises.
  // This avoids the large jumps caused by adding/removing a set on every exercise.
  const targetTotal = clamp(Math.round(totalBase * weekRule.volume), chosen.length, chosen.length * 5);
  const result = [...base];
  const floorFor = (role) => (weekRule.phase === "deload" || weekRule.spacingRecovery ? 1 : role === "primary" ? 2 : 1);
  const addPriority = { primary: 0, secondary: 1, accessory: 2, core: 3 };
  const removePriority = { accessory: 0, core: 1, secondary: 2, primary: 3 };

  let current = result.reduce((sum, value) => sum + value, 0);
  if (current < targetTotal) {
    const order = chosen
      .map(({ slot }, index) => ({ index, role: slot.role }))
      .sort((a, b) => (addPriority[a.role] ?? 9) - (addPriority[b.role] ?? 9) || a.index - b.index);
    while (current < targetTotal) {
      let changed = false;
      for (const item of order) {
        if (current >= targetTotal) break;
        if (result[item.index] >= 5) continue;
        result[item.index] += 1;
        current += 1;
        changed = true;
      }
      if (!changed) break;
    }
  } else if (current > targetTotal) {
    const order = chosen
      .map(({ slot }, index) => ({ index, role: slot.role }))
      .sort((a, b) => (removePriority[a.role] ?? 9) - (removePriority[b.role] ?? 9) || b.index - a.index);
    while (current > targetTotal) {
      let changed = false;
      for (const item of order) {
        if (current <= targetTotal) break;
        const floor = floorFor(item.role);
        if (result[item.index] <= floor) continue;
        result[item.index] -= 1;
        current -= 1;
        changed = true;
      }
      if (!changed) break;
    }
  }

  return result;
}

function repRangeFor(goal, exercise, phase) {
  if (exercise.unit === "сек.") {
    if (phase === "deload") return { min: 20, max: 30, label: "20–30 сек." };
    return { min: 25, max: 45, label: "25–45 сек." };
  }
  if (exercise.exerciseType === "core") return { min: 6, max: 12, label: ["unilateral", "contralateral"].includes(exercise.laterality) ? "6–12/сторона" : "6–12" };

  const primary = exercise.exerciseType === "compound";
  const isolation = ["isolation", "accessory"].includes(exercise.exerciseType);
  const ranges = {
    strength: primary ? [3, 6] : isolation ? [8, 12] : [6, 10],
    muscle: primary ? [6, 10] : isolation ? [12, 20] : [8, 12],
    fat_loss: primary ? [8, 12] : [12, 18],
    wellness: primary ? [8, 12] : [10, 15],
    endurance: primary ? [12, 18] : [15, 25],
    functional: primary ? [6, 12] : [10, 16],
    posture: primary ? [8, 12] : [12, 20],
    return: [8, 12]
  };
  let [min, max] = ranges[goal] || ranges.wellness;

  if (phase === "adaptation") {
    min += 2;
    max += 2;
  } else if (phase === "intensity" || phase === "peak") {
    if (primary) {
      min = Math.max(3, min - 2);
      max = Math.max(min + 2, max - 2);
    }
  } else if (phase === "deload") {
    min = Math.max(5, min);
    max = Math.max(min + 3, max);
  }
  return { min, max, label: `${min}–${max}` };
}

function chooseRest(goal, exercise, role, phase) {
  let rest = GOALS[goal]?.baseRest || 90;
  if (exercise.exerciseType === "isolation" || role === "accessory" || role === "core") rest = Math.min(rest, 75);
  if (goal === "strength" && role === "primary") rest = 180;
  if (phase === "peak" && role === "primary") rest += 30;
  return clamp(Math.round(rest / 15) * 15, 45, 240);
}

function roundLoad(value, increment = 0.5) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.max(increment, Math.round(value / increment) * increment);
}

function estimateStartingLoad(profile, exercise, equipmentUsed) {
  if (exercise.unit !== "кг" || !equipmentUsed.some((item)=>LOAD_EQUIPMENT.has(item))) return 0;
  const weight = Number(profile.weight) || 65;
  const levelFactor = profile.level === "advanced" ? 0.24 : profile.level === "intermediate" ? 0.17 : 0.1;
  const patternFactor = {
    squat: 0.8,
    hip_hinge: 1,
    hip_extension: 0.95,
    unilateral_knee_dominant: 0.5,
    horizontal_push: 0.35,
    vertical_push: 0.3,
    horizontal_pull: 0.45,
    vertical_pull: 0.5,
    scapular_pull: 0.25,
    horizontal_abduction: 0.2,
    shoulder_abduction: 0.16,
    hip_abduction: 0.22,
    plantar_flexion: 0.35,
    anti_extension: 0
  }[exercise.movementPattern] ?? 0.3;
  const ageFactor = Number(profile.age) >= 60 ? 0.88 : Number(profile.age) >= 50 ? 0.94 : 1;
  return roundLoad(weight * levelFactor * patternFactor * ageFactor, exercise.exerciseType === "isolation" ? 0.5 : 1);
}

function estimatePrescriptionSeconds(entries) {
  // Warm-up and cooldown; transitions between exercises; controlled working reps
  // or actual target seconds. Unilateral sets include both sides.
  return 420 + entries.reduce((seconds,entry)=> {
    const sides = ["unilateral","contralateral"].includes(entry.laterality) ? 2 : 1;
    const effort = entry.repRange.max * (entry.unit === "сек." ? 1 : 3) * sides;
    return seconds + entry.sets * effort + Math.max(0,entry.sets-1)*entry.rest + 60;
  },0);
}

function fitWorkoutDuration(entries,duration) {
  const seconds = duration * 60;
  const removalOrder = ["accessory","core","secondary","primary"];
  while(estimatePrescriptionSeconds(entries)>seconds){
    const adjustable=removalOrder.map(role=>entries.findLast(item=>item.role===role && item.sets>1)).find(Boolean);
    if(!adjustable) break;
    adjustable.sets--;
  }
  return Math.ceil(estimatePrescriptionSeconds(entries)/60);
}

function buildWorkout({ sessionKey, sessionIndex, dayIndex, weekRule, profile, goal, level, cycleNumber, usedInWeek, poolByPattern }) {
  const blueprint = SESSION_LIBRARY[sessionKey] || SESSION_LIBRARY.full_a;
  const duration = Number(profile.duration) || 45;
  const maxExercises = duration <= 35 ? 4 : duration <= 45 ? 5 : 6;
  const selectedIds = new Set();
  const chosen = [];
  const missingRequiredSlots = [];
  const sourceSlots=duration>=60 && blueprint.slots.length<6 ? [...blueprint.slots, {
    role:"accessory",patterns:["hip_abduction","plantar_flexion","anti_lateral_flexion","scapular_pull"],targets:[],required:false
  }] : blueprint.slots;
  const orderedSlots = [
    ...sourceSlots.map((slot, slotIndex) => ({ slot, slotIndex })).filter(({ slot }) => slot.required),
    ...sourceSlots.map((slot, slotIndex) => ({ slot, slotIndex })).filter(({ slot }) => !slot.required)
  ];

  for (const { slot, slotIndex } of orderedSlots) {
    if (chosen.length >= maxExercises) {
      if (slot.required) missingRequiredSlots.push({ slotIndex, role: slot.role, patterns: slot.patterns, targets: slot.targets, reason: "duration_capacity" });
      continue;
    }
    const exercise = chooseExercise(slot, {
      profile,
      goal,
      level,
      cycleNumber,
      variationBlock: weekRule.variationBlock,
      sessionIndex,
      slotIndex,
      usedInWeek,
      poolByPattern
    }, selectedIds);
    if (!exercise) {
      if (slot.required) missingRequiredSlots.push({ slotIndex, role: slot.role, patterns: slot.patterns, targets: slot.targets, reason: "no_compatible_exercise" });
      continue;
    }
    selectedIds.add(exercise.id);
    usedInWeek.set(exercise.id, (usedInWeek.get(exercise.id) || 0) + 1);
    chosen.push({ exercise, slot, slotIndex });
  }

  const setBudget = allocateSetBudget(chosen, level, goal, weekRule);
  const exercisesForWorkout = chosen.map(({ exercise, slot, slotIndex }, exerciseIndex) => {
    const reps = repRangeFor(goal, exercise, weekRule.phase);
    const sets = setBudget[exerciseIndex] ?? baseSets(level, goal, slot.role);
    const equipmentUsed = resolveExerciseEquipment(exercise,profile);
    const loadProfile = {
      ...exerciseLoadFields(equipmentUsed, exercise.unit === "сек.", exercise.id),
      dumbbellMode: equipmentUsed.includes("dumbbells") ? profile.dumbbellMode : null,
      maxDumbbellKg: equipmentUsed.includes("dumbbells") ? profile.maxDumbbellKg : null
    };
    const estimated = estimateStartingLoad(profile,exercise,equipmentUsed);
    const suggestedWeight = constrainPrescriptionLoad(loadProfile,estimated);
    const plannedWeight = constrainPrescriptionLoad(loadProfile,roundLoad(estimated * weekRule.intensity,exercise.exerciseType==="isolation" ? 0.5 : 1));

    return {
      ...loadProfile,
      id: exercise.id,
      order: exerciseIndex + 1,
      slotIndex,
      name: exercise.name,
      muscle: exercise.muscle,
      movementPattern: exercise.movementPattern,
      exerciseType: exercise.exerciseType,
      laterality: exercise.laterality,
      sets,
      target: reps.label,
      repRange: { min: reps.min, max: reps.max },
      rest: chooseRest(goal, exercise, slot.role, weekRule.phase),
      suggestedWeight,
      plannedWeight,
      loadMultiplier: weekRule.intensity,
      rpeTarget: weekRule.rpe,
      role: slot.role
    };
  });

  const estimatedDuration = fitWorkoutDuration(exercisesForWorkout,duration);
  return {
    id: `c${cycleNumber}-w${weekRule.week}-d${sessionIndex + 1}`,
    dayIndex,
    dayName: DAY_NAMES[dayIndex],
    title: blueprint.title,
    duration,
    estimatedDuration,
    recovery: Boolean(weekRule.spacingRecovery),
    focus: blueprint.focus,
    focusKey: sessionKey,
    accent: blueprint.accent,
    phase: weekRule.phase,
    phaseLabel: weekRule.phaseLabel,
    status: "planned",
    coverage: {
      status: missingRequiredSlots.length ? "limited" : "complete",
      requiredSlots: blueprint.slots.filter((slot) => slot.required).length,
      resolvedRequiredSlots: blueprint.slots.filter((slot) => slot.required).length - missingRequiredSlots.length,
      missingRequiredSlots
    },
    exercises: exercisesForWorkout
  };
}

function normalizeTrainingDays(profile, daysPerWeek) {
  const requested = Array.isArray(profile.trainingDays)
    ? [...new Set(profile.trainingDays.filter((day)=>day != null && day !== "").map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))]
    : [];
  const defaults = {
    2: [0, 3],
    3: [0, 2, 4],
    4: [0, 1, 3, 5],
    5: [0, 1, 2, 4, 5]
  }[daysPerWeek];
  const result = requested.slice(0, daysPerWeek);
  for (const day of defaults) {
    if (result.length >= daysPerWeek) break;
    if (!result.includes(day)) result.push(day);
  }
  return result.sort((a, b) => a - b);
}

const COVERAGE_GROUPS = Object.freeze({
  knee_dominant: { label: "Коленно-доминантное движение", patterns: ["squat", "unilateral_knee_dominant"] },
  hip_dominant: { label: "Тазобедренное разгибание / hinge", patterns: ["hip_hinge", "hip_extension"] },
  push: { label: "Жим верхней части тела", patterns: ["horizontal_push", "vertical_push"] },
  pull: { label: "Тяга верхней части тела", patterns: ["horizontal_pull", "vertical_pull"] },
  posterior_shoulder: { label: "Лопатки / задняя дельта", patterns: ["scapular_pull", "horizontal_abduction"] },
  core: { label: "Стабилизация корпуса", patterns: ["anti_extension", "anti_rotation", "anti_lateral_flexion"] }
});

function requiredCoverageGroups(profile = {}) {
  if (profile.focus === "glutes") return ["knee_dominant", "hip_dominant", "pull"];
  if (profile.focus === "upper") return ["push", "pull"];
  if (profile.focus === "posture" || profile.goal === "posture") return ["pull", "posterior_shoulder", "core"];
  return ["knee_dominant", "hip_dominant", "push", "pull"];
}

function equipmentSuggestionsForPatterns(patterns, profile, level) {
  const available = normalizeEquipment(profile);
  const suggestions = new Set();
  for (const exercise of Object.values(exercises)) {
    if (!exercise.productionReady || !levelAllows(exercise, level)) continue;
    if (!patterns.includes(exercise.movementPattern)) continue;
    for (const option of actualEquipmentOptions(exercise)) {
      const missing = option.filter((item) => !available.has(item));
      if (missing.length === 1 && canPerformExercise(exercise,{...profile,equipment:[...available,...missing]})) suggestions.add(missing[0]);
    }
  }
  return [...suggestions].sort();
}

function summarizeWeekPrescription(workouts = []) {
  const entries = workouts.flatMap((workout) => workout.exercises || []);
  const totalSets = entries.reduce((sum, entry) => sum + Number(entry.sets || 0), 0);
  const avgRpeTarget = entries.length ? entries.reduce((sum, entry) => sum + Number(entry.rpeTarget || 0), 0) / entries.length : 0;
  const avgRest = entries.length ? entries.reduce((sum, entry) => sum + Number(entry.rest || 0), 0) / entries.length : 0;
  const avgRepMin = entries.length ? entries.reduce((sum, entry) => sum + Number(entry.repRange?.min || 0), 0) / entries.length : 0;
  const avgRepMax = entries.length ? entries.reduce((sum, entry) => sum + Number(entry.repRange?.max || 0), 0) / entries.length : 0;
  return {
    totalSets,
    avgRpeTarget: Math.round(avgRpeTarget * 10) / 10,
    avgRest: Math.round(avgRest),
    avgRepMin: Math.round(avgRepMin * 10) / 10,
    avgRepMax: Math.round(avgRepMax * 10) / 10
  };
}

function evaluatePlanCoverage(weeks, profile, level, variant) {
  const requirements = requiredCoverageGroups(profile);
  const weekly = weeks.map((week) => {
    const patterns = new Set((week.workouts || []).flatMap((workout) => (workout.exercises || []).map((exercise) => exercise.movementPattern)));
    const missingGroups = requirements.filter((groupId) => !COVERAGE_GROUPS[groupId].patterns.some((pattern) => patterns.has(pattern)));
    const missingRequiredSlots = (week.workouts || []).flatMap((workout) => (workout.coverage?.missingRequiredSlots || []).map((slot) => ({ workoutId: workout.id, focusKey: workout.focusKey, ...slot })));
    return { week: week.week, missingGroups, missingRequiredSlots };
  });
  const missingGroups = [...new Set(weekly.flatMap((week) => week.missingGroups))];
  const missingRequiredSlots = weekly.flatMap((week) => week.missingRequiredSlots);
  const suggestions = Object.fromEntries(missingGroups.map((groupId) => [groupId, equipmentSuggestionsForPatterns(COVERAGE_GROUPS[groupId].patterns, profile, level)]));
  const status = missingGroups.length || missingRequiredSlots.length ? "limited" : "complete";
  return {
    status,
    variant,
    note: variant === "floor_only"
      ? "Выбран план без инвентаря: ноги, жим, задняя цепь, лопатки и корпус. Работа лопаток не заменяет тягу с сопротивлением."
      : variant === "limited_pull"
        ? "План использует доступный инвентарь. Работа лопаток не считается тягой; добавив подходящее сопротивление, можно включить настоящую тягу."
        : "",
    requiredGroups: requirements.map((id) => ({ id, ...COVERAGE_GROUPS[id] })),
    missingGroups: missingGroups.map((id) => ({ id, ...COVERAGE_GROUPS[id], equipmentSuggestions: suggestions[id] })),
    missingRequiredSlotCount: missingRequiredSlots.length,
    weekly
  };
}

function sessionTrainingRegions(key) {
  if (["upper_pull","upper_push","posture_upper","floor_upper"].includes(key)) return ["upper"];
  if (["lower_strength","lower_volume","floor_lower"].includes(key)) return ["lower"];
  return ["upper","lower"];
}

function ruleForSession({weekRule, sessionKey, previousKey, adjacent, goal, level}) {
  let rule={...weekRule};
  if (goal==="return") {
    rule={...rule,volume:rule.volume*.9,intensity:Math.min(rule.intensity,1),rpe:Math.min(rule.rpe,7)};
  } else if(level==="beginner"){
    rule.rpe=Math.min(rule.rpe,8);
  }
  if(adjacent && sessionTrainingRegions(sessionKey).some((region)=>sessionTrainingRegions(previousKey).includes(region))){
    rule={...rule,spacingRecovery:true, volume:rule.volume*.82,intensity:rule.intensity*.92,rpe:Math.min(rule.rpe,7)};
  }
  return rule;
}

export function generatePlan(profile = {}, options = {}) {
  profile = normalizePlanProfile(profile);
  const {goal,daysPerWeek,level,trainingDays:preferredDays} = profile;
  const cycleNumber = clamp(Math.trunc(Number(options.cycleNumber) || 1), 1, 999);
  if (!Object.keys(exercises).length) throw new Error("Библиотека упражнений не загружена. Сохранённый план не изменён.");
  const floorOnly = !profile.equipment.some((item)=>item!=="bodyweight");
  const poolByPattern = new Map();
  for (const item of Object.values(exercises)) {
    if (!levelAllows(item,level) || !canPerformExercise(item,profile)) continue;
    const pool=poolByPattern.get(item.movementPattern) || [];
    pool.push(item);
    poolByPattern.set(item.movementPattern,pool);
  }
  const hasPull = [...PULL_PATTERNS].some((pattern)=>poolByPattern.has(pattern));
  const variant = floorOnly ? "floor_only" : hasPull ? "standard" : "limited_pull";
  const scheme = variant==="standard" ? selectProgramScheme(profile) : {
    id: variant, label: floorOnly ? "Дом · без инвентаря" : "Дом / зал · доступное оборудование",
    sessions: profile.focus==="glutes" ? ["floor_full_a","floor_full_b","floor_lower","floor_upper","floor_full_c"]
      : profile.focus==="posture" || goal==="posture" ? ["floor_full_b","floor_full_c","floor_full_a","floor_upper","floor_lower"]
      : profile.focus==="upper" ? ["floor_full_a","floor_full_c","floor_upper","floor_lower","floor_full_b"]
      : ["floor_full_a","floor_full_b","floor_full_c","floor_upper","floor_lower"]
  };

  const weeks = WEEK_RULES.map((weekRule) => {
    const usedInWeek = new Map();
    const workouts = preferredDays.map((dayIndex,sessionIndex)=>{
      const sessionKey = scheme.sessions[sessionIndex % scheme.sessions.length];
      const previousIndex=(sessionIndex + preferredDays.length-1) % preferredDays.length;
      const previousKey=scheme.sessions[previousIndex % scheme.sessions.length];
      const adjacent = (dayIndex - preferredDays[previousIndex] + 7) % 7 === 1;
      return buildWorkout({sessionKey,sessionIndex,dayIndex,weekRule:ruleForSession({weekRule,sessionKey,previousKey,adjacent,goal,level}),
        profile,goal,level,cycleNumber,usedInWeek,poolByPattern});
    });
    return {
      week: weekRule.week,
      phase: weekRule.phase,
      phaseLabel: weekRule.phaseLabel,
      volumeMultiplier: weekRule.volume,
      intensityMultiplier: weekRule.intensity,
      rpeTarget: weekRule.rpe,
      variationBlock: weekRule.variationBlock,
      prescription: summarizeWeekPrescription(workouts),
      workouts
    };
  });

  const coverage = evaluatePlanCoverage(weeks, profile, level, variant);
  const workouts = clone(weeks[0].workouts);
  if (workouts[0]) workouts[0].status = "today";

  return {
    id: `plan-c${cycleNumber}-${Date.now()}`,
    planRevision: PLAN_REVISION,
    createdAt: new Date().toISOString(),
    goal,
    goalLabel: GOALS[goal].label,
    schemeId: scheme.id,
    schemeLabel: scheme.label,
    cycleNumber,
    cycleWeeks: CYCLE_WEEKS,
    week: 1,
    daysPerWeek,
    coverage,
    summary: `${scheme.label} · ${daysPerWeek} тренировки в неделю · ${Number(profile.duration) || 45} минут · 8-недельная периодизация`,
    rules: [
      "Двигательный паттерн — жёсткое ограничение: упражнение не подменяется другим движением только из-за совпадения мышцы.",
      "Если обязательный паттерн нельзя закрыть доступным оборудованием, план явно помечается как ограниченный, а не маскирует пропуск fallback-ом.",
      "Вариации меняются блоками каждые 2–3 недели; основные паттерны сохраняются для отслеживания прогресса.",
      "Объём и RPE меняются по фазам: адаптация → объём → интенсивность → тяжёлый блок → разгрузка.",
      "Double progression: сначала повторения в заданном диапазоне, затем небольшой шаг нагрузки.",
      "Соседние дни с повторной нагрузкой на тот же отдел тела получают более лёгкую сессию.",
      "Боль имеет приоритет над прогрессией: болезненное движение не продавливается через силу."
    ],
    weeks,
    workouts
  };
}

function parseTargetRange(entry = {}) {
  if (entry.repRange && Number(entry.repRange.min) > 0 && Number(entry.repRange.max) >= Number(entry.repRange.min)) {
    return { min: Number(entry.repRange.min), max: Number(entry.repRange.max) };
  }
  const numbers = String(entry.target || "").match(/\d+(?:[.,]\d+)?/g)?.map((value) => Number(value.replace(",", "."))) || [];
  if (numbers.length >= 2) return { min: numbers[0], max: numbers[1] };
  if (numbers.length === 1) return { min: numbers[0], max: numbers[0] };
  return { min: 8, max: 12 };
}

function loadIncrement(entry) {
  if (entry.exerciseType === "isolation" || ["shoulder_abduction", "horizontal_abduction", "scapular_pull"].includes(entry.movementPattern)) return 0.5;
  if (["squat", "hip_hinge", "hip_extension"].includes(entry.movementPattern)) return 2;
  return 1;
}

function historyForExercise(history, entry) {
  const gear = Array.isArray(entry.equipmentUsed) ? entry.equipmentUsed.join("|") : "";
  return (Array.isArray(history) ? history : [])
    .filter(log=>log?.status !== "incomplete")
    .flatMap(log=>Array.isArray(log?.entries) ? log.entries : [])
    .filter(previous=>previous.exerciseId===entry.exerciseId &&
      Array.isArray(previous.sets) && previous.sets.length>0 && previous.sets.every(set=>set.done===true) &&
      (!gear || gear===(previous.equipmentUsed || []).join("|")) &&
      (entry.dumbbellMode!=="fixed" || parsedKg(entry.maxDumbbellKg)===parsedKg(previous.maxDumbbellKg)))
    .slice(-3);
}

function explicitRpe(entry) {
  if (entry?.rpe == null || entry.rpe === "" || entry.rpeRecorded === false) return null;
  const rpe = Number(entry.rpe);
  return Number.isFinite(rpe) && rpe >= 1 && rpe <= 10 ? rpe : null;
}

function analyzeEntry(entry, globalContext) {
  const hasLoggedSets = Array.isArray(entry.sets) && entry.sets.length > 0;
  const sets = hasLoggedSets ? entry.sets
    : [{ weight: entry.weight, reps: entry.reps, done: entry.completed !== false }];
  const completedSets = sets.filter((set) => set.done === true);
  const range = parseTargetRange(entry);
  const rpe = explicitRpe(entry);
  const pain = Number(entry.pain || 0);
  const recordedLoad = entry.unit === "кг" ? loggedWorkingLoad(entry) : null;
  const currentBaseWeight = entry.unit === "кг" && globalContext.catalogId ? (recordedLoad ?? 0) : Number(entry.baseWeight ?? entry.weight) || 0;
  const currentWorkingWeight = completedSets.length
    ? Math.max(...completedSets.map((set) => Number(set.weight) || 0))
    : Number(entry.weight) || 0;
  const reps = completedSets.map((set) => Number(set.reps) || 0);
  const allAtTop = hasLoggedSets && completedSets.length > 0 && completedSets.length === sets.length && reps.every((value) => value >= range.max);
  const allAtLeastMin = hasLoggedSets && completedSets.length > 0 && completedSets.length === sets.length && reps.every((value) => value >= range.min);
  const belowMin = reps.some((value) => value > 0 && value < range.min) || completedSets.length < sets.length;
  const recent = historyForExercise(globalContext.history, entry);
  const repeatedHard = recent.slice(-2).length === 2 && recent.slice(-2).every((item) => explicitRpe(item) >= 9);
  const fixed = entry.dumbbellMode==="fixed" && parsedKg(entry.maxDumbbellKg)!==null;
  const heavyDeload = globalContext.phase==="deload";
  const capLoad = (weight)=>constrainPrescriptionLoad({...entry,unit:entry.unit||"кг"},weight);

  let strategy = "maintain";
  let action = "Оставить вес";
  let nextWeight = capLoad(currentBaseWeight || currentWorkingWeight);
  let note = "Сохрани вес и улучши стабильность повторений.";

  if (pain >= 5 || entry.painFlag) {
    strategy = "replace";
    action = "Снизить / заменить";
    nextWeight = fixed ? null : capLoad(currentBaseWeight > 0 ? roundLoad(currentBaseWeight * 0.85, 0.5) : 0);
    note = "Боль имеет приоритет: останови болезненное движение и используй безболезненную альтернативу.";
  } else if (globalContext.readiness < 45 || rpe >= 9.5 || repeatedHard) {
    strategy = "reduce";
    action = "Снизить нагрузку";
    nextWeight = fixed ? null : capLoad(currentBaseWeight > 0 ? roundLoad(currentBaseWeight * 0.92, 0.5) : 0);
    note = fixed
      ? "При неизменяемом весе снизь число подходов или выбери более лёгкий вариант. Не используй гантель, если с ней не остаётся запаса."
      : "Усталость или усилие слишком высокие. Снизь нагрузку и верни запас повторений.";
  } else if (heavyDeload) {
    action = "Сохранить разгрузку";
    note = "На разгрузочной неделе не добавляй вес и не компенсируй меньший объём работой до отказа.";
  } else if (allAtTop && rpe !== null && rpe <= 8 && globalContext.readiness >= 60) {
    if (entry.unit === "кг" && currentBaseWeight > 0) {
      const increment = loadIncrement(entry);
      const proposed = roundLoad(currentBaseWeight + increment, increment);
      const limit = parsedKg(entry.maxDumbbellKg);
      if (fixed || (limit!==null && proposed>limit)) {
        action = "Закрепить повторы";
        note = "Вес ограничен инвентарём. Сохрани чистую технику и контролируемый темп; добавляй вес только при наличии подходящего следующего шага.";
      } else {
        strategy = "increase_load";
        action = "Добавить вес";
        nextWeight = capLoad(proposed);
        note = entry.dumbbellMode==="adjustable"
          ? "Добавь небольшой доступный шаг гантели, не превышая указанный предел. Если такого шага нет, оставь вес."
          : `Верхняя граница выполнена во всех подходах при RPE ${rpe}. Следующий шаг — небольшой рост нагрузки.`;
      }
    } else {
      strategy = "increase_difficulty";
      action = "Усложнить";
      note = "Верхняя граница выполнена уверенно. Увеличь время/амплитуду или перейди к более сложной вариации.";
    }
  } else if (allAtLeastMin && rpe !== null && !belowMin && !allAtTop) {
    strategy = "add_reps";
    action = "Добавить повторения";
    note = `Вес сохраняем. Цель — приблизить каждый подход к ${range.max} повторениям без роста RPE.`;
  } else if (belowMin) {
    strategy = "maintain";
    action = "Закрепить";
    note = `Не повышай вес: сначала верни все рабочие подходы минимум к ${range.min} повторениям.`;
  }

  return {
    exerciseId: entry.exerciseId,
    name: entry.name,
    strategy,
    action,
    nextWeight,
    unit: entry.unit || "кг",
    targetRange: range,
    note
  };
}

export function analyzeWorkout(payload = {}) {
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  const safeReadiness=(input)=>Number.isFinite(Number(input??7)) ? clamp(Number(input??7),1,10) : 7;
  const sleep = safeReadiness(payload.readiness?.sleep);
  const energy = safeReadiness(payload.readiness?.energy);
  const mood = safeReadiness(payload.readiness?.mood);
  const readiness = Math.round(((sleep + energy + mood) / 30) * 100);
  const pain = entries.some((entry) => Number(entry.pain || 0) >= 5 || entry.painFlag);
  const measuredRpe = entries
    .filter((entry) => Array.isArray(entry.sets) && entry.sets.some((set) => set.done === true))
    .map(explicitRpe)
    .filter((value) => value !== null);
  const avgRpe = measuredRpe.length
    ? measuredRpe.reduce((sum, value) => sum + value, 0) / measuredRpe.length
    : null;
  const completionFractions = entries.map((entry) => {
    if (Array.isArray(entry.sets)) return entry.sets.length ? entry.sets.filter((set) => set.done === true).length / entry.sets.length : 0;
    return entry.completed === false ? 0 : 1;
  });
  const completion = completionFractions.length
    ? completionFractions.reduce((sum, value) => sum + value, 0) / completionFractions.length
    : 0;

  const incomplete = completion < 1 || payload.status === "incomplete";
  const phase=payload.phase || "";
  const recommendations = incomplete
    ? entries.filter((entry) => Number(entry.pain || 0) >= 5 || entry.painFlag)
      .map((entry) => analyzeEntry(entry, { readiness, phase, history: [] }))
    : entries.map((entry) => analyzeEntry(entry, { readiness, phase, history: payload.history || [], catalogId:payload.catalogId }));

  const counts = recommendations.reduce((acc, item) => {
    acc[item.strategy] = (acc[item.strategy] || 0) + 1;
    return acc;
  }, {});

  let state = "maintain";
  let headline = "Закрепляем рабочий уровень";
  let summary = "Вес не форсируем: улучшаем повторения, технику и запас до следующего шага.";

  if (pain) {
    state = "reduce";
    headline = "Сначала убираем болезненное движение";
    summary = "В журнале отмечена боль. Прогрессия для проблемного движения остановлена до безболезненной замены или оценки причины.";
  } else if (incomplete) {
    state = "insufficient";
    headline = "Недостаточно данных";
    summary = "Тренировка не завершена. Нагрузка следующей тренировки не меняется.";
  } else if (readiness < 45 || (avgRpe !== null && avgRpe >= 9) || (counts.reduce || 0) >= Math.ceil(entries.length / 2)) {
    state = "deload";
    headline = "Нагрузку лучше облегчить";
    summary = "Восстановление, RPE или завершённость подходов показывают, что сейчас полезнее вернуть запас, а не добавлять нагрузку.";
  } else if ((counts.increase_load || 0) + (counts.increase_difficulty || 0) > 0) {
    state = "progress";
    headline = "Есть основания прогрессировать";
    summary = "Только упражнения, где достигнута верхняя граница повторений при допустимом RPE, получают следующий шаг нагрузки.";
  } else if ((counts.add_reps || 0) > 0) {
    state = "reps";
    headline = "Следующий шаг — повторения";
    summary = "Double progression работает: вес остаётся прежним, пока подходы не дойдут до верхней границы диапазона.";
  }

  const volume = entries.reduce((total, entry) => {
    if (entry.unit === "сек.") return total; // Kilogram-seconds are not repetition volume.
    const sets = Array.isArray(entry.sets) ? entry.sets : [];
    return total + sets.filter((set) => set.done === true).reduce((sum, set) => sum + (Number(set.weight) || 0) * (Number(set.reps) || 0), 0);
  }, 0);

  return {
    createdAt: new Date().toISOString(),
    state,
    headline,
    summary,
    metrics: {
      completion: Math.round(completion * 100),
      avgRpe: avgRpe === null ? null : Number(avgRpe.toFixed(1)),
      readiness,
      volume: Math.round(volume)
    },
    recommendations,
    safety: pain
      ? "При острой, нарастающей или необычной боли тренировку следует прекратить и обратиться к квалифицированному специалисту."
      : "Умеренная мышечная усталость допустима; резкая суставная, простреливающая или неврологическая боль — нет."
  };
}
