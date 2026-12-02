export function addSetLog(exercise, { maxSets = 10 } = {}) {
  if (!exercise || !Array.isArray(exercise.setLogs)) return { added: false, reason: "invalid_exercise" };
  if (exercise.setLogs.length >= maxSets) return { added: false, reason: "max_sets" };

  const previous = exercise.setLogs.at(-1) || {
    weight: exercise.suggestedWeight || "",
    reps: Number.parseInt(exercise.target, 10) || 10
  };

  exercise.setLogs.push({
    set: exercise.setLogs.length + 1,
    weight: previous.weight,
    reps: previous.reps,
    done: false
  });

  exercise.sets = exercise.setLogs.length;
  return { added: true, set: exercise.setLogs.at(-1) };
}

export function removeLastSetLog(exercise, { minSets = 1 } = {}) {
  if (!exercise || !Array.isArray(exercise.setLogs)) return { removed: false, reason: "invalid_exercise" };
  if (exercise.setLogs.length <= minSets) return { removed: false, reason: "min_sets" };
  const removed = exercise.setLogs.pop();
  exercise.setLogs.forEach((set, index) => { set.set = index + 1; });
  exercise.sets = exercise.setLogs.length;
  return { removed: true, set: removed };
}

export function workoutStatus(log) {
  if (log?.status === "incomplete") return "incomplete";
  const entries = Array.isArray(log?.entries) ? log.entries : [];
  // Older entries already have done flags. Do not infer a workout from duration
  // or from default values in unchecked sets.
  return entries.length && entries.every(entry => entry.completed !== false
    && Array.isArray(entry.sets) && entry.sets.length
    && entry.sets.every(set => set.done === true)) ? "completed" : "incomplete";
}

export function recordedRpe(entry) {
  // Old sessions initialized RPE with the planned value. Until explicitly
  // selected in this version, a stored number is not a measurement.
  if (entry?.rpeRecorded !== true || entry.rpe == null || entry.rpe === "") return null;
  const rpe = Number(entry.rpe);
  return Number.isFinite(rpe) && rpe >= 1 && rpe <= 10 ? rpe : null;
}
