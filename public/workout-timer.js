// performance.now() samples belong only to this document. Persist measured
// milliseconds, never a clock anchor or a wall-clock timestamp.
export const WORKOUT_CHECKPOINT_MS = 1_000;
const MAX_UNOBSERVED_MS = 6 * WORKOUT_CHECKPOINT_MS;
const validMs = value => Number.isSafeInteger(value) && value >= 0;
const validSample = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const sampleMs = value => validSample(value) ? Math.floor(value) : null;

export function startWorkoutClock(now) {
  const sample = sampleMs(now);
  return { elapsedMs: 0, runningSince: sample, partial: sample === null };
}

export function restoreWorkoutClock(saved) {
  if (saved?.version !== 1 || !validMs(saved.elapsedMs) || typeof saved.partial !== "boolean") {
    return { elapsedMs: 0, runningSince: null, partial: true };
  }
  return { elapsedMs: saved.elapsedMs, runningSince: null, partial: saved.partial };
}

export function checkpointWorkoutClock(clock, now) {
  if (!clock || clock.runningSince === null) return clock;
  const sample = sampleMs(now);
  const delta = sample === null ? -1 : sample - clock.runningSince;
  if (delta < 0 || delta > MAX_UNOBSERVED_MS || !validMs(clock.elapsedMs + delta)) {
    // The app was suspended or a sample cannot be trusted. Do not count the
    // gap. Require a deliberate resume rather than invent missing time.
    return { ...clock, runningSince: null, partial: true };
  }
  return { ...clock, elapsedMs: clock.elapsedMs + delta, runningSince: sample };
}

export function pauseWorkoutClock(clock, now) {
  if (!clock) return clock;
  return { ...checkpointWorkoutClock(clock, now), runningSince: null };
}

export function resumeWorkoutClock(clock, now) {
  if (!clock || clock.runningSince !== null) return clock;
  return { ...clock, runningSince: sampleMs(now) };
}

export function workoutClockSnapshot(clock) {
  if (!clock) return null;
  return { version: 1, elapsedMs: clock.elapsedMs, partial: clock.partial };
}

export function workoutClockSeconds(clock, now) {
  return Math.floor((checkpointWorkoutClock(clock, now)?.elapsedMs ?? 0) / 1_000);
}

export function formatWorkoutDuration(seconds) {
  const n = Number.isFinite(seconds) && seconds >= 0 && seconds <= Number.MAX_SAFE_INTEGER ? Math.floor(seconds) : 0;
  const pad = value => String(value).padStart(2, "0");
  const mmss = `${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}`;
  return n < 3600 ? mmss : `${pad(Math.floor(n / 3600))}:${mmss}`;
}

export function historicDuration(log) {
  const value = log?.duration;
  const seconds = (typeof value === "number" || (typeof value === "string" && value.trim() !== ""))
    && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= Number.MAX_SAFE_INTEGER
    ? Math.floor(Number(value)) : null;
  const source = seconds === null ? "legacy" : (["active", "partial", "manual"].includes(log?.durationSource) ? log.durationSource : "legacy");
  // Older versions tracked wall time. Keep the original in the history, but
  // only aggregate seconds known to be active or confirmed by the user.
  return { seconds, source, countedSeconds: source === "legacy" ? 0 : seconds ?? 0 };
}

export function parseWorkoutDuration(value) {
  const match = /^([0-9]{1,10}):([0-5][0-9]):([0-5][0-9])$/.exec(String(value).trim());
  if (!match) return null;
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return Number.isSafeInteger(seconds) ? seconds : null;
}

export function manuallyCorrectDuration(log, seconds) {
  if (!log || !Number.isSafeInteger(seconds) || seconds < 0) return null;
  return { ...log, originalDuration: Object.hasOwn(log, "originalDuration") ? log.originalDuration : (log.duration ?? null), duration: seconds, durationSource: "manual" };
}

// The single recorded number is seconds per side; these are two advisory
// intervals in the same set, not two sets or a change to the logged dose.
export function intervalSide(timer, perSide) {
  return perSide ? (timer?.side === 2 ? 2 : 1) : null;
}

export function intervalComplete(timer, perSide) {
  return intervalSide(timer, perSide) === 1
    ? { action: "Начать вторую сторону", note: "Первая сторона завершена. Сменишь сторону — запусти отсчёт." }
    : { action: "Повторить", note: perSide ? "Обе стороны завершены. Отметь подход." : "Время вышло. Отметь подход, когда закончишь." };
}

export function startSetInterval({exerciseId,setIndex,seconds,perSide,previous}, now) {
  const side = perSide && previous && intervalSide(previous, true) === 1 ? 2 : perSide ? 1 : null;
  const chosen = side === 2 ? previous.seconds ?? seconds : seconds;
  const duration = Number.isFinite(chosen) ? Math.floor(Math.max(1,Math.min(3600,chosen))) : 20;
  return {exerciseId,setIndex,until:now+duration*1000,pausedMs:null,notified:false,seconds:duration,...(side ? {side}: {})};
}
