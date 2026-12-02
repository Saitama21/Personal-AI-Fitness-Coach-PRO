import assert from "node:assert/strict";
import { muscles } from "../public/catalog.js";

const phaseOrder = new Map([["warmup", 0], ["main", 1], ["cooldown", 2]]);
const distinct = values => [...new Set(values)];
const muscleKey = label => label.toLocaleLowerCase("ru-RU").replaceAll("ё", "е");
const uniqueMuscles = (values, except = []) => {
  const known = new Set(except.map(muscleKey));
  return values.filter(label => {
    const key = muscleKey(label);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
};

export function workoutFocus(record, technique) {
  const exerciseAt = step => {
    const details = technique.get(step.exerciseId);
    assert.ok(details?.status === "ready" && details.primaryMuscle?.name, `${record.id}: missing reviewed technique for ${step.exerciseId}`);
    return details;
  };
  let previous = -1;
  for (const step of record.steps) {
    const order = phaseOrder.get(step.phase);
    assert.ok(order != null && order >= previous, `${record.id}: expected explicit phase in order warmup → main → cooldown`);
    previous = order;
  }
  const main = record.steps.filter(step => step.phase === "main");
  assert.ok(main.length, `${record.id}: no main workout steps`);
  assert.ok(main.some(step => step.exerciseId === record.hero), `${record.id}: the cover must show an exercise from the main block`);
  const primaryExerciseId = record.focusExercise ?? record.hero;
  const primaryStep = main.find(step => step.exerciseId === primaryExerciseId);
  assert.ok(primaryStep, `${record.id}: focus exercise must be in the main block`);
  const primary = exerciseAt(primaryStep);
  const others = main.filter(step => step !== primaryStep).map(exerciseAt);
  const isCardio = primary.category === "cardio";
  const muscleGroups = uniqueMuscles([primary, ...others].map(exercise => exercise.primaryMuscle.name));
  const supportingMuscleGroups = uniqueMuscles([
    ...[primary, ...others].flatMap(exercise => exercise.secondaryMuscles.map(m => m.name)),
    ...record.steps.filter(step => step.phase !== "main").flatMap(step => {
      const exercise = exerciseAt(step);
      return [exercise.primaryMuscle.name, ...exercise.secondaryMuscles.map(m => m.name)];
    })
  ], muscleGroups);
  return {
    primaryExerciseId,
    focusLabel: isCardio ? "Кардио · общая выносливость" : primary.primaryMuscle.name,
    focusCategory: isCardio ? "cardio" : primary.category ?? primary.primaryMuscle.group,
    muscleGroups,
    supportingMuscleGroups
  };
}

// The sealed archive has no step phases. Its headline is editorial, not
// calculated from the first exercise. Check that it is actually represented
// by listed exercises (primary or secondary), never infer phases retroactively.
export function auditLegacyWorkoutFocus(cards, technique) {
  let secondaryOnly = 0;
  for (const card of cards) {
    const primaryLabel = card.muscleGroups?.[0];
    assert.ok(primaryLabel, `${card.id}: no legacy editorial focus`);
    const groups = Object.entries(muscles).filter(([, [, pattern]]) => pattern.test(primaryLabel)).map(([key]) => key);
    assert.ok(groups.length, `${card.id}: unknown legacy headline muscle ${primaryLabel}`);
    const all = card.exercises.map(item => technique.get(item.exerciseId));
    assert.ok(all.every(Boolean), `${card.id}: missing exercise technique for focus audit`);
    assert.ok(!all.some(item => item.category === "cardio"), `${card.id}: aerobic step without explicit phase fields`);
    const main = new Set(all.map(item => item.primaryMuscle.group));
    if (groups.some(group => main.has(group))) continue;
    const auxiliary = new Set(all.flatMap(item => item.secondaryMuscles.map(m => m.group)));
    assert.ok(distinct(groups).some(group => auxiliary.has(group)), `${card.id}: editorial focus ${primaryLabel} is not represented in exercise anatomy`);
    secondaryOnly++;
  }
  return { reviewed: cards.length, secondaryOnly };
}
