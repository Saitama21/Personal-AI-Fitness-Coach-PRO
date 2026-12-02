import { prescriptionLabel } from "./prescription-label.js";
import { exerciseLoadFields, formatWorkoutAdvice, recordedLoadKind, sameRecordedLoad } from "./engine/recommendation-copy.js";
import { emergencyCoachReply } from "./coach-safety.js?v=glass-5";
import { localCoachReply } from "./coach-local.js?v=glass-7";
import { dumbbellRestriction, previewDumbbellAdaptation, previewPlanUpdate, capAdaptedPlan } from "./coach-adaptation.js";
import { checkedProfileEdit, dumbbellModes, equipmentNames, inventoryDumbbells, sexNames } from "./profile-edit.js";
import { analyzeWorkout, canPerformExercise, findExerciseAlternatives, isCompatibleReplacementUnit, generatePlan, setExerciseCatalog, resolveExerciseEquipment, constrainPrescriptionLoad } from "./engine/plan-engine.js";
import { exerciseFilters, resolveExercisePhoto, removeRetiredVisuals } from "./exercise-cards.js?v=catalog-preview-2-dev-2";
import { exerciseLibraryView, exerciseResults, exerciseCardView } from "./exercise-cards-view.js?v=catalog-preview-2-dev-2";
import { defaultFilters, catalogWorkout } from "./catalog.js?v=catalog-preview-2-dev-2";
import { icon, photo, homeView, trainersView, catalogView, catalogResults, filtersView, detailView, progressView, profileView } from "./forma-v2.js?v=catalog-preview-2-dev-2";
import { addSetLog, removeLastSetLog, workoutStatus, recordedRpe } from "./workout-state.js?v=glass-2";
import {
  installRuntimeDiagnostics,
  captureDomSnapshot,
  auditExerciseVisuals,
  auditDataIntegrity,
  runtimeDiagnosticsSnapshot,
  collectEnvironment,
  sanitizeAppState,
  summarizeReport,
  downloadAuditJson
} from "./diagnostics.js?v=glass-9";

import {
  WORKOUT_CHECKPOINT_MS, startWorkoutClock, restoreWorkoutClock, checkpointWorkoutClock,
  pauseWorkoutClock, resumeWorkoutClock, workoutClockSnapshot, workoutClockSeconds,
  formatWorkoutDuration, historicDuration, parseWorkoutDuration, manuallyCorrectDuration,
  intervalComplete, intervalSide, startSetInterval
} from "./workout-timer.js";

installRuntimeDiagnostics();

const state = {
  screen: "home",
  onboardingStep: 1,
  catalog: [],
  trainer: "diana",
  theme: "dark",
  saved: [],
  filters: defaultFilters(),
  filterDraft: defaultFilters(),
  selectedCard: null,
  detailTab: "overview",
  viewedPlanWeek: null,
  period: "30",
  pending: [],
  synchronizing: false,
  online: navigator.onLine,
  profile: null,
  plan: null,
  exercises: [],
  exerciseCards: [],
  exerciseCardFilters: exerciseFilters(),
  activeWorkout: null,
  workoutIndex: 0,
  workoutClock: null,
  restTimer: null,
  holdTimer: null,
  timerId: null,
  logs: [],
  analyses: [],
  messages: [
    { role: "ai", text: "Привет. Я работаю по локальным правилам, без языковой модели. Могу показать адаптацию к инвентарю, объяснить текущую программу и сверить записанную нагрузку." }
  ],
  config: { aiEnabled: false, mode: "local", version: "2.0.0-glass.10-catalog.2-dev.1" },
  deferredInstall: null,
  auditRunning: false,
  lastAuditReport: null
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const root = $("#screenRoot");
const modalRoot = $("#modalRoot");

const icons = {
  play: '<svg viewBox="0 0 24 24"><path d="m9 6 9 6-9 6Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>',
  dumbbell: '<svg viewBox="0 0 24 24"><path d="M4 10v4M7 8v8M17 8v8M20 10v4M7 12h10"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 15.5A8 8 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M12 22c4 0 7-3 7-7 0-3-1.5-5.5-4.5-8 .2 3-1.3 4.4-2.5 5.2.2-4-1.8-7.2-5-9.2.4 4-2 6.3-2 10 0 5 3 9 7 9Z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  rotate: '<svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 8.2A7 7 0 0 1 18.5 6M17.9 15.8A7 7 0 0 1 5.5 18"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z"/><path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/></svg>'
};

function escapeHtml(value = "") {
  return String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

let saveStateTimer = null;

function scheduleSaveState(delay = 180) {
  clearTimeout(saveStateTimer);
  saveStateTimer = setTimeout(() => {
    saveStateTimer = null;
    saveState();
  }, delay);
}

function saveState() {
  // App Audit renders temporary workout states. Never persist those simulations.
  if (state.auditRunning) return;
  const activeSession = state.activeWorkout ? {
    planId: state.plan?.id || null,
    workout: state.activeWorkout,
    workoutIndex: state.workoutIndex,
    workoutClock: workoutClockSnapshot(state.workoutClock),
    restTimer: state.restTimer,
    holdTimer: state.holdTimer
  } : null;
  localStorage.setItem("forma-ai-state", JSON.stringify({
    schemaVersion: 5,
    trainer: state.trainer,
    theme: state.theme,
    saved: state.saved,
    pending: state.pending,
    profile: state.profile,
    plan: state.plan,
    activeSession,
    logs: state.logs,
    analyses: state.analyses,
    messages: state.messages.slice(-30)
  }));
}

function migrateProfile(profile) {
  if (!profile) return null;
  const migrated = structuredClone(profile);
  const legacyEquipment = Array.isArray(migrated.equipment) ? migrated.equipment : [];
  if (!migrated.trainingLocation) {
    migrated.trainingLocation = legacyEquipment.includes("gym") ? "gym" : "home";
  }
  if (legacyEquipment.includes("gym")) {
    migrated.equipment = [...new Set(["bodyweight", "dumbbells", "barbell", "cable", "machine", ...legacyEquipment.filter(item => !["gym", "home"].includes(item))])];
  } else {
    migrated.equipment = legacyEquipment.filter((item) => !["gym", "home"].includes(item));
    if (!migrated.equipment.includes("bodyweight")) migrated.equipment.push("bodyweight");
  }
  migrated.focus ||= "balanced";
  migrated.sex ||= "unspecified";
  return migrated;
}

function loadState() {
  try {
    const saved = removeRetiredVisuals(JSON.parse(localStorage.getItem("forma-ai-state") || "null"));
    if (!saved) return;
    state.trainer = saved.trainer === "ivan" ? "ivan" : "diana";
    state.theme = ["dark","light","system"].includes(saved.theme) ? saved.theme : "dark";
    state.saved = Array.isArray(saved.saved) ? saved.saved.filter(id => typeof id === "string") : [];
    state.pending = Array.isArray(saved.pending) ? saved.pending : [];
    state.profile = migrateProfile(saved.profile);
    state.plan = saved.plan || null;
    const session = saved.activeSession;
    if (session?.workout?.exercises?.length && (session.workout.catalogId || (session.planId && session.planId === state.plan?.id))) {
      state.activeWorkout = session.workout;
      state.workoutIndex = Math.max(0, Math.min(Number(session.workoutIndex) || 0, Math.max(0, session.workout.exercises?.length - 1)));
      state.workoutClock = restoreWorkoutClock(session.workoutClock);
      state.restTimer = session.restTimer || null;
      state.holdTimer = session.holdTimer || null;
    }
    state.logs = Array.isArray(saved.logs) ? saved.logs : [];
    state.analyses = Array.isArray(saved.analyses) ? saved.analyses : [];
    if (saved.messages?.length) state.messages = saved.messages;
  } catch (error) {
    console.warn("State restore failed", error);
  }
}

async function api(path, options = {}) {
  if (!navigator.onLine) throw Object.assign(new Error("Без интернета: функция недоступна."), { offline: true });
  let response;
  try { response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  }); } catch { throw Object.assign(new Error("Нет связи с сервером."), { offline: true }); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.details?.join(" ") || data.error || "Ошибка запроса"), { status: response.status });
  return data;
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  $("#toastRoot").append(node);
  setTimeout(() => node.remove(), 2600);
}

function workoutClockPaused() {
  return state.workoutClock?.runningSince == null;
}

function formatTimer() {
  return formatWorkoutDuration(workoutClockSeconds(state.workoutClock, performance.now()));
}

function workoutTimerMarkup() {
  const paused = workoutClockPaused();
  const label = paused ? "Продолжить отсчёт" : "Поставить тренировку на паузу";
  return `<div class="workout-clock"><div class="workout-clock-time"><time id="workoutTimer" aria-label="Время тренировки">${formatTimer()}</time><small class="workout-clock-status" role="status"${paused ? "" : " hidden"}>На паузе</small></div><button type="button" class="v2-ico workout-clock-toggle" data-action="toggle-workout-clock" aria-label="${label}" title="${label}">${icon(paused ? "play" : "pause")}</button></div>`;
}

function workoutTimerNotice() {
  return `<p class="subtle workout-clock-notice" role="note"${state.workoutClock?.partial ? "" : " hidden"}>Часть времени не удалось восстановить. Счётчик показывает только измеренное время.</p>`;
}

function reflectWorkoutClock() {
  const display = $("#workoutTimer");
  if (display) {
    const text = formatTimer();
    if (display.textContent !== text) display.textContent = text;
  }
  const status = $(".workout-clock-status");
  if (status) status.hidden = !workoutClockPaused();
  const notice = $(".workout-clock-notice");
  if (notice) notice.hidden = !state.workoutClock?.partial;
  const button = $('.workout-clock-toggle');
  if (!button) return;
  const paused = workoutClockPaused();
  const label = paused ? "Продолжить отсчёт" : "Поставить тренировку на паузу";
  if (button.getAttribute("aria-label") !== label) {
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = icon(paused ? "play" : "pause");
  }
}

function checkpointActiveWorkout({ pause = false, visibleOnly = false } = {}) {
  if (state.resetting || state.auditRunning || !state.activeWorkout || workoutClockPaused() ||
      (visibleOnly && document.visibilityState === "hidden")) return;
  if (state.screen === "workout") collectCurrentExercise();
  state.workoutClock = (pause ? pauseWorkoutClock : checkpointWorkoutClock)(state.workoutClock, performance.now());
  saveState();
  reflectWorkoutClock();
  if (workoutClockPaused()) activeWorkoutStatus();
}

const variantPhotoIds=new Set(["reverse_lunge","split_squat"]);
function photoVariant(id,prescription=null) {
  if(!variantPhotoIds.has(id)||!prescription)return null;
  if(prescription.loadMode==="bodyweight")return "bodyweight";
  if(prescription.loadMode==="external")return null;
  if(Array.isArray(prescription.equipmentUsed)&&prescription.equipmentUsed.length===1&&prescription.equipmentUsed[0]==="bodyweight")return "bodyweight";
  const equipment=state.profile?.equipment||[];
  return equipment.length>0&&equipment.every(e=>e==="bodyweight")?"bodyweight":null;
}
function exercisePicture(id, trainer = null, preferred = null, prescription = null) {
  const variant=photoVariant(id,prescription);
  return resolveExercisePhoto(state.exerciseCards,state.catalog,id,trainer,preferred,variant)
    || resolveExercisePhoto(state.exerciseCards,state.catalog,id,null,null,variant);
}
function exerciseArt(id, trainer = state.trainer, prescription = null) {
  const selected = exercisePicture(id,trainer,null,prescription);
  return selected ? photo(selected) : '<span class="v2-technique-label">Техника</span>';
}

function rpeLabel(value) {
  const labels = { 1: "Очень легко", 2: "Очень легко", 3: "Легко", 4: "Легко", 5: "Легко", 6: "Умеренно", 7: "Рабоче", 8: "Тяжело", 9: "Очень тяжело", 10: "Предел" };
  return labels[Number(value)] || "Рабоче";
}

function painLabel(value) {
  const n = Number(value);
  if (n === 0) return "Нет боли";
  if (n <= 3) return "Лёгкий дискомфорт";
  if (n <= 5) return "Заметная боль";
  return "Остановиться";
}

function formatCountdown(seconds) {
  const safe = Math.max(0, Math.ceil(Number(seconds) || 0));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function restRemainingSeconds() {
  if (state.restTimer?.pausedMs != null) return Math.ceil(state.restTimer.pausedMs / 1000);
  if (!state.restTimer?.until) return 0;
  return Math.max(0, Math.ceil((Number(state.restTimer.until) - Date.now()) / 1000));
}

function clearRestTimer({ persist = true } = {}) {
  state.restTimer = null;
  if (persist) saveState();
}

function startRestTimer(exercise, setIndex) {
  const duration = Math.max(15, Number(exercise?.rest) || 60);
  state.restTimer = {
    exerciseId: exercise.id,
    setIndex,
    duration,
    until: Date.now() + duration * 1000,
    notified: false
  };
  saveState();
}

function restTimerMarkup(exercise) {
  if (!state.restTimer || state.restTimer.exerciseId !== exercise.id) return "";
  const left = restRemainingSeconds();
  const remaining = Math.min(1, left / (state.restTimer.duration || 1));
  return `<section class="v2-rest" id="restTimerPanel"><div class="v2-rest-ring" style="--remaining:${remaining * 100}%">
    <div><output id="restTimerValue">${left ? formatCountdown(left) : "Готово"}</output><small id="restTimerLabel">${left ? "Отдых" : "Можно начинать"}</small>
    <button class="v2-ico" data-action="rest-pause" aria-label="${state.restTimer.pausedMs != null ? "Продолжить таймер" : "Приостановить таймер"}" ${left ? "" : "disabled"}>${icon(state.restTimer.pausedMs != null ? "play" : "pause")}</button></div>
    </div><div class="v2-rest-controls"><button class="secondary-button" data-action="rest-add">+15 сек.</button><button class="secondary-button" data-action="rest-skip">${left ? "Пропустить" : "Скрыть"}</button></div></section>`;
}

function paintRestArc() {
  const panel=$(".v2-rest-ring");
  if (!panel || !state.restTimer) return;
  const ms=state.restTimer.pausedMs ?? Math.max(0,state.restTimer.until-Date.now());
  panel.style.setProperty("--remaining",(100*Math.min(1,ms/(1000*(state.restTimer.duration||1))))+"%");
}
function updateRestTimerUi() {
  const panel = $("#restTimerPanel");
  if (!panel || !state.restTimer) return;
  const left = restRemainingSeconds();
  const text = left ? formatCountdown(left) : "Готово";
  if ($("#restTimerValue").textContent !== text) $("#restTimerValue").textContent=text;
  paintRestArc();
  if (left || state.restTimer.notified) return;
  $("#restTimerLabel").textContent = "Можно начинать";
  $("[data-action=rest-pause]", panel).disabled = true;
  $("[data-action=rest-skip]", panel).textContent = "Скрыть";
  state.restTimer.notified = true;
  navigator.vibrate?.([120, 80, 120]);
  saveState();
}

function holdRemaining(timer=state.holdTimer){
 if(!timer)return null;
 return Math.max(0,timer.pausedMs ?? (timer.until-Date.now()));
}
function timedSet(exercise){
 return exercise.setLogs.findIndex(set=>!set.done);
}
function holdTimerMarkup(exercise){
 if(exercise.unit!=="сек.")return "";
 const timer=state.holdTimer?.exerciseId===exercise.id ? state.holdTimer : null;
 const setIndex=timer?.setIndex??timedSet(exercise);
 if(setIndex<0)return "";
 const planned=Math.max(1,Number(exercise.setLogs[setIndex]?.reps)||exercise.repRange?.min||20);
 const remaining=timer?holdRemaining(timer):planned*1000;
 const completed=intervalComplete(timer,exercise.perSide);
 const side=intervalSide(timer,exercise.perSide);
 const label=!timer?"Запустить":remaining===0?completed.action:timer.pausedMs!=null?"Продолжить":"Пауза";
 const isMovement=recordedLoadKind(exercise)==="duration";
 return `<section class="v2-panel lg-hold"><div><small>${isMovement?"Рабочий интервал":"Удержание"} · подход ${setIndex+1}${side?` · сторона ${side}/2`:""}</small><output id="holdClock" aria-label="${isMovement?"Время рабочего интервала":"Время удержания"}">${formatCountdown(Math.ceil(remaining/1000))}</output></div>
  <button class="primary-button" data-action="toggle-hold" ${restRemainingSeconds()>0&&!timer?"disabled":""}>${label}</button>
  ${timer?'<button class="v2-ico" data-action="reset-hold" aria-label="Сбросить таймер">'+icons.rotate+'</button>':''}
  <small id="holdComplete" role="status">${timer&&remaining===0?completed.note:""}</small></section>`;
}
function paintHoldTimer(){
 const clock=$("#holdClock"),timer=state.holdTimer;
 if(!clock)return;
 const toggle=$('[data-action="toggle-hold"]');
 if(!timer){if(toggle)toggle.disabled=restRemainingSeconds()>0;return;}
 const remaining=holdRemaining(timer),text=formatCountdown(Math.ceil(remaining/1000));
 if(clock.textContent!==text)clock.textContent=text;
 if(remaining===0 && !timer.notified){
   timer.notified=true;
   const step=state.activeWorkout?.exercises[state.workoutIndex];
   const completed=intervalComplete(timer,step?.perSide);
   toggle.textContent=completed.action;
   $("#holdComplete").textContent=completed.note;
   navigator.vibrate?.(120);saveState();
 }
}

function lastExercisePerformance(exerciseId) {
  for (let index = state.logs.length - 1; index >= 0; index -= 1) {
    const log = state.logs[index];
    if (workoutStatus(log) !== "completed") continue;
    const entry = (log.entries || []).find((item) => item.exerciseId === exerciseId);
    if (entry) return { log, entry };
  }
  return null;
}

function lastExerciseRecommendation(exercise) {
  const previous = lastExercisePerformance(exercise.id);
  if (!previous || !sameRecordedLoad(previous.entry, exercise)) return null;
  const analysis = state.analyses.findLast(item => item.workoutId === previous.log.id && item.metrics?.completion === 100);
  return analysis ? formatWorkoutAdvice(analysis, previous.log).recommendations.find(rec => rec.exerciseId === exercise.id) : null;
}

function performanceSummary(entry) {
  const sets = (entry?.sets || []).filter((set) => set.done !== false);
  if (!sets.length) return "нет завершённых подходов";
  const reps = sets.map((set) => Number(set.reps) || 0);
  if (entry?.unit === "сек.") {
    const side = entry.perSide || entry.target?.includes("на сторону") ? " на сторону" : "";
    const durations = `${reps.join(" / ")} сек.${side}`;
    const known = sets.filter(set => Number(set.weight) > 0);
    if (!known.length) return durations;
    const fmt = value => new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(value);
    if (known.length===sets.length && sets.every(set=>Number(set.weight)===Number(sets[0].weight))) {
      return `${fmt(sets[0].weight)} кг · ${durations}`;
    }
    return sets.map((set,i)=>`${reps[i]} сек.${side}${Number(set.weight)>0?` · ${fmt(set.weight)} кг`:""}`).join(" / ");
  }
  const weights = sets.map((set) => Number(set.weight) || 0);
  const positiveWeights = weights.filter((value) => value > 0);
  if (positiveWeights.length && new Set(positiveWeights).size === 1) {
    return `${new Intl.NumberFormat("ru-RU").format(positiveWeights[0])} кг × ${reps.join(" / ")}`;
  }
  if (positiveWeights.length) return sets.map((set) => `${Number(set.weight) || 0}×${Number(set.reps) || 0}`).join(" · ");
  return `${reps.join(" / ")} повт.`;
}

function workoutInsightMarkup(exercise) {
  const previous = lastExercisePerformance(exercise.id);
  const recommendation = lastExerciseRecommendation(exercise);
  const currentTarget = `${exercise.setLogs.length} × ${prescriptionLabel(exercise)} · RPE ${exercise.rpeTarget}`;
  const previousDate = previous ? new Date(previous.log.createdAt).toLocaleDateString("ru-RU", { day: "2-digit", month: "short" }) : null;
  return `<div class="workout-insights">
    <div class="workout-insight"><span>Сегодня</span><b>${escapeHtml(currentTarget)}</b><small>${exercise.plannedWeight ? `Стартовый ориентир ${exercise.plannedWeight} ${escapeHtml(exercise.unit)}` : "Нагрузка по технике и целевому RPE"}</small></div>
    <div class="workout-insight"><span>Прошлый раз</span><b>${previous ? escapeHtml(performanceSummary(previous.entry)) : "Первое выполнение"}</b><small>${previous ? `${previousDate} · RPE ${recordedRpe(previous.entry) ?? "—"}${Number(previous.entry.pain) > 0 ? ` · боль ${previous.entry.pain}/10` : ""}` : "FORMA сохранит фактические подходы после тренировки"}</small></div>
    ${recommendation ? `<div class="workout-insight recommendation"><span>Следующий шаг</span><b>${escapeHtml(recommendation.action)}</b><small>${escapeHtml(recommendation.note)}</small></div>` : ""}
  </div>`;
}

function painGuidanceMarkup(pain, exerciseId) {
  const value = Number(pain) || 0;
  if (value <= 0) return "";
  if (value <= 3) return `<div class="pain-guidance mild"><b>Есть дискомфорт</b><span>Снизь темп или амплитуду. Боль не должна нарастать от подхода к подходу.</span></div>`;
  if (value <= 5) return `<div class="pain-guidance warning"><b>Не форсируй движение</b><span>Снизь нагрузку и выбери безболезненную амплитуду. Если ощущение сохраняется — замени упражнение.</span><button data-action="open-replacement">Подобрать замену</button></div>`;
  return `<div class="pain-guidance danger"><b>Останови это упражнение</b><span>Резкую, нарастающую или необычную боль не тренируем через силу. Перейди на безболезненную альтернативу.</span><button data-action="open-replacement">Заменить упражнение</button></div>`;
}

function updatePainGuidance() {
  const host = $("#painGuidance");
  const exercise = state.activeWorkout?.exercises?.[state.workoutIndex];
  if (!host || !exercise) return;
  host.innerHTML = painGuidanceMarkup(exercise.pain, exercise.id);
}

function openRestEditor() {
  collectCurrentExercise();
  const exercise = state.activeWorkout?.exercises?.[state.workoutIndex];
  if (!exercise) return;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-close-modal><section class="bottom-sheet"><div class="sheet-handle"></div>
    <div class="sheet-head"><div><p class="eyebrow">Отдых между подходами</p><h2>${escapeHtml(exerciseName(exercise))}</h2><p class="subtle">Измени базовый отдых для следующих подходов этого упражнения. Текущий запущенный таймер не пересчитывается.</p></div><button class="close-button" data-close-modal aria-label="Закрыть">×</button></div>
    <div class="form-grid"><div class="field full"><label>Секунды</label><input id="restSeconds" inputmode="numeric" type="number" min="30" max="300" step="15" value="${Number(exercise.rest) || 60}" /></div></div>
    <div class="rest-presets">${[45,60,75,90,105,120,150,180].map((value) => `<button data-rest-preset="${value}">${value}с</button>`).join("")}</div>
    <button class="primary-button wide" style="margin-top:12px" data-action="save-rest">Сохранить отдых</button>
  </section></div>`;
}

function saveRestEditor() {
  const exercise = state.activeWorkout?.exercises?.[state.workoutIndex];
  if (!exercise) return;
  const value = Math.round((Number($("#restSeconds")?.value) || exercise.rest || 60) / 15) * 15;
  exercise.rest = Math.min(300, Math.max(30, value));
  modalRoot.innerHTML = "";
  saveState();
  renderWorkout();
  toast(`Отдых: ${exercise.rest} сек.`);
}

function plannedReplacementOptions(exercise,workout) {
  return findExerciseAlternatives({exerciseId:exercise.id,profile:state.profile,excludeIds:workout.exercises.map(e=>e.id),limit:6})
    .filter(option=>isCompatibleReplacementUnit(exercise.unit,exerciseMap().get(option.id)?.unit));
}
const floorSquatPause = exercise => exercise?.id==="bodyweight_squat" && exercise.loadMode!=="external" && exercise.formVariant!=="pause" && Number(exercise.pain||0)<4
  && (exercise.setLogs||[]).some(set=>!set.done);

async function openReplacement() {
  collectCurrentExercise();
  const workout=state.activeWorkout;
  const exercise=workout?.exercises?.[state.workoutIndex];
  if (!exercise) return;
  try {
    const items = plannedReplacementOptions(exercise,workout).map(item=>{
      const meta=exerciseMap().get(item.id);
      const proposed=makeReplacementExercise(exercise,meta,exercise.setLogs.filter(set=>!set.done).length);
      return `<button class="replacement-option" data-replacement-id="${escapeHtml(item.id)}"><span class="replacement-art">${exerciseArt(item.id,workout.trainerId||state.trainer,exerciseInventory(meta))}</span><span><b>${escapeHtml(exerciseName(item))}</b><small>${escapeHtml(prescriptionLabel(proposed))} · ${escapeHtml(item.muscle)} · ${escapeHtml(item.reason)}</small></span><span class="replacement-arrow">→</span></button>`;
    });
    if(floorSquatPause(exercise))items.push(`<button class="replacement-option" data-replacement-variant="pause"><span class="replacement-art">${exerciseArt(exercise.id,state.trainer,exercise)}</span><span><b>${escapeHtml(exerciseName(exercise))}: с паузой</b><small>${escapeHtml(prescriptionLabel(exercise))} · короткая пауза в комфортной глубине.</small></span><span class="replacement-arrow">→</span></button>`);
    modalRoot.innerHTML = `<div class="modal-backdrop" data-close-modal><section class="bottom-sheet replacement-sheet"><div class="sheet-handle"></div>
      <div class="sheet-head"><div><p class="eyebrow">Замена упражнения</p><h2>${escapeHtml(exerciseName(exercise))}</h2><p class="subtle">${escapeHtml(prescriptionLabel(exercise))}</p><p class="subtle">Только варианты с тем же типом движения и совместимым оборудованием. Замена действует на текущую тренировку.</p></div><button class="close-button" data-close-modal aria-label="Закрыть">×</button></div>
      <div class="replacement-list">${items.length?items.join(""):`<div class="empty-state"><div class="emoji">↺</div><h3>Совместимой замены пока нет</h3><p class="subtle">FORMA не будет подсовывать другое движение только ради заполнения карточки.</p></div>`}</div>
    </section></div>`;
  } catch (error) { modalRoot.innerHTML = "";toast(error.message); }
}

function applySquatPause() {
  collectCurrentExercise();
  const exercise=state.activeWorkout?.exercises?.[state.workoutIndex];
  if(!floorSquatPause(exercise))return;
  exercise.formVariant="pause";
  for(const set of exercise.setLogs)if(!set.done)set.formVariant="pause";
  closeAppModal();saveState();renderWorkout();
  toast("Пауза добавлена только к оставшимся подходам");
}

function exerciseInventory(meta) {
  const equipmentUsed=resolveExerciseEquipment(meta,state.profile);
  return {...exerciseLoadFields(equipmentUsed,meta.unit==="сек.",meta.id),dumbbellMode:equipmentUsed.includes("dumbbells")?state.profile?.dumbbellMode:null,maxDumbbellKg:equipmentUsed.includes("dumbbells")?state.profile?.maxDumbbellKg:null};
}

function makeReplacementExercise(previous, replacementMeta, setCount) {
  const count = Math.max(1, setCount);
  const inventory=exerciseInventory(replacementMeta);
  const weight=constrainPrescriptionLoad({...inventory,unit:replacementMeta.unit},0);
  const range=String(replacementMeta.defaultReps||"").match(/\d+/g)?.map(Number)||[];
  const repRange=range.length?{min:range[0],max:range[1]??range[0]}:previous.repRange;
  const target=repRange?(repRange.min===repRange.max?repRange.min:repRange.min+"–"+repRange.max)
    +(replacementMeta.unit==="сек."?" сек.":" повт.")+(replacementMeta.laterality==="unilateral"?" на сторону":""):previous.target;
  return {
    ...previous,
    id: replacementMeta.id,
    name: replacementMeta.name,
    muscle: replacementMeta.muscle,
    movementPattern: replacementMeta.movementPattern,
    exerciseType: replacementMeta.exerciseType,
    unit: inventory.unit,
    repRange,target,perSide:replacementMeta.laterality==="unilateral",formVariant:null,
    ...inventory,
    rest: Number(replacementMeta.rest) || previous.rest,
    suggestedWeight: weight,
    plannedWeight: weight,
    sets: count,
    replacedFrom: previous.id,
    stoppedEarly: false,
    setLogs: Array.from({ length: count }, (_, index) => ({
      set: index + 1, weight:weight||"", reps:repRange?.min||10, done: false
    })),
    rpe: null,
    rpeRecorded: false,
    pain: 0
  };
}

function applySessionReplacement(replacementId) {
  collectCurrentExercise();
  const replacementMeta = state.exercises.find((item) => item.id === replacementId);
  const workout = state.activeWorkout;
  const current = workout?.exercises?.[state.workoutIndex];
  if (!replacementMeta || !current || !plannedReplacementOptions(current,workout).some(option=>option.id===replacementId)) return toast("Замена несовместима с движением или оборудованием.");

  const completed = current.setLogs.filter((set) => set.done);
  const remaining = current.setLogs.length - completed.length;
  clearRestTimer({ persist: false });

  if (completed.length === 0) {
    workout.exercises[state.workoutIndex] = makeReplacementExercise(current, replacementMeta, current.setLogs.length);
  } else if (remaining > 0) {
    current.setLogs = completed.map((set, index) => ({ ...set, set: index + 1 }));
    current.sets = completed.length;
    current.stoppedEarly = true;
    const replacement = makeReplacementExercise(current, replacementMeta, remaining);
    replacement.replacedAfter = current.id;
    workout.exercises.splice(state.workoutIndex + 1, 0, replacement);
    state.workoutIndex += 1;
  } else {
    toast("Все подходы уже завершены — переходи к следующему упражнению");
    modalRoot.innerHTML = "";
    return;
  }

  modalRoot.innerHTML = "";
  saveState();
  renderWorkout();
  toast(`Замена: ${replacementMeta.name}`);
}

function phaseForWeek(plan, week = plan?.week || 1) {
  if (!plan?.weeks?.length) return null;
  return plan.weeks.find((item) => item.week === Math.max(1, Number(week) || 1)) || plan.weeks[0] || null;
}

const EQUIPMENT_LABELS = Object.freeze({
  bodyweight: "собственный вес",
  dumbbells: "гантели",
  barbell: "штанга",
  cable: "блочный тренажёр",
  machine: "тренажёры"
});

function constraintSummary(plan = state.plan) {
  const coverage = plan?.coverage;
  if (!coverage || coverage.status !== "limited") return null;
  const missing = (coverage.missingGroups || []).map((group) => group.label);
  const suggestions = [...new Set((coverage.missingGroups || []).flatMap((group) => group.equipmentSuggestions || []))];
  return {
    missing,
    suggestions,
    missingText: missing.length ? missing.join(", ") : "часть обязательных двигательных паттернов",
    suggestionText: suggestions.length ? suggestions.map((item) => EQUIPMENT_LABELS[item] || equipmentNames[item] || item).join(", ") : "добавить совместимое оборудование или упражнение в базу"
  };
}

function constraintBanner(plan = state.plan) {
  const summary = constraintSummary(plan);
  if (!summary) return "";
  const floorOnly=plan.coverage.variant==="floor_only";
  const title=floorOnly?"Домашняя программа без инвентаря":"Программа под доступное оборудование";
  const note=floorOnly?"Есть безопасная программа для пола. Тягу с сопротивлением без опоры или инвентаря она не имитирует.":"Ни одно недоступное движение не подменено упражнением с другой механикой.";
  return `<article class="constraint-banner" role="status"><b>${title}</b><p>${note} Не покрыто: ${escapeHtml(summary.missingText)}.</p><small>Для полного покрытия: ${escapeHtml(summary.suggestionText)}</small></article>`;
}

function copySuggestedWeights(fromPlan, toPlan) {
  const weights = new Map();
  const collect = (workouts = []) => workouts.forEach((workout) => (workout.exercises || []).forEach((exercise) => {
    if (exercise.suggestedWeight) weights.set(exercise.id, Math.max(weights.get(exercise.id) || 0, exercise.suggestedWeight));
  }));
  collect(fromPlan?.workouts);
  (fromPlan?.weeks || []).forEach((week) => collect(week.workouts));

  const apply = (workouts = []) => workouts.forEach((workout) => (workout.exercises || []).forEach((exercise) => {
    if (exercise.loadMode !== "external") {
      exercise.suggestedWeight = 0;
      exercise.plannedWeight = 0;
      return;
    }
    if(workout.status==="done"||!weights.has(exercise.id))return;
    exercise.suggestedWeight = constrainPrescriptionLoad(exercise,weights.get(exercise.id));
    if (exercise.unit === "кг") {
      exercise.plannedWeight = constrainPrescriptionLoad(exercise,Math.round(exercise.suggestedWeight * (exercise.loadMultiplier || 1) * 2) / 2);
    }
  }));
  apply(toPlan?.workouts);
  (toPlan?.weeks || []).forEach((week) => apply(week.workouts));
}

function getTodayWorkout() {
  return state.plan?.workouts?.find(workout => workout.status === "today") || null;
}

const exerciseMap = () => new Map(state.exercises.map(e => [e.id, e]));
const exerciseName = e => state.exerciseCards.find(card=>card.id===e?.id)?.name || state.exercises.find(x=>x.id===e?.id)?.name || e?.name || e?.id || "";
const currentCard = () => state.catalog.find(c => c.id === state.selectedCard);
const banner = () => !state.online ? '<p class="v2-network" role="status">Офлайн · каталог, план, журнал, помощник и расчёт прогрессии работают на устройстве.</p>' :
  state.pending.length ? '<p class="v2-network" role="status">Ожидают анализа: ' + state.pending.length + ' <button class="text-button" data-action="sync-pending">Повторить</button></p>' : '';

function activeWorkoutStatus(){
 const el=$("#activeWorkoutStatus");
 const w=state.activeWorkout;
 el.hidden=!w || !state.profile || state.editingProfile || state.screen==="workout";
 if(el.hidden){el.textContent="";return;}
 const sets=w.exercises.flatMap(e=>e.setLogs||[]);
 el.innerHTML=`<aside class="lg-session-banner" aria-label="Открытая тренировка"><div><b>${workoutClockPaused() ? "Тренировка на паузе" : "Тренировка идёт"}</b><small>${sets.filter(s=>s.done).length} из ${sets.length} подходов</small></div><button class="text-button" data-action="resume-session">Продолжить</button><button class="lg-end-session" data-action="request-finish-workout">Завершить</button></aside>`;
}
function requestFinishWorkout(){
 if(!state.activeWorkout)return;
 if(state.screen==="workout")collectCurrentExercise();
 const sets=state.activeWorkout.exercises.flatMap(e=>e.setLogs||[]);
 const n=sets.filter(s=>s.done).length;
 profileSheet("Завершить тренировку?",`<p>Отмечено ${n} из ${sets.length} подходов. В журнал попадут только фактически выполненные подходы.</p><button class="secondary-button wide" data-close-modal>Отмена</button><button class="primary-button wide" data-action="confirm-finish-workout">Завершить и сохранить</button>`);
}

function render() {
  clearInterval(state.timerId);
  $("#networkStatus").innerHTML = banner();
  activeWorkoutStatus();
  if (!state.profile || state.editingProfile) return renderOnboarding();
  $(".topbar").hidden = true;
  const focused = ["workout","filters","detail","trainers"].includes(state.screen);
  $(".bottom-nav").hidden = focused;
  $("#app").classList.toggle("workout-mode", focused);
  const main = ({plan:"home",coach:"profile",exerciseLibrary:"catalog"})[state.screen] || state.screen;
  $$(".nav-item").forEach((button,index) => {
    const pressed = button.dataset.screen === main;
    button.classList.toggle("active", pressed);
    if (pressed) { button.setAttribute("aria-current", "page"); $(".bottom-nav").style.setProperty("--lg-selected",index); }
    else button.removeAttribute("aria-current");
  });
  const library = exerciseMap();
  if (state.screen === "home") root.innerHTML = homeView(state, getTodayWorkout(), library);
  if (state.screen === "catalog") root.innerHTML = catalogView(state, library);
  if (state.screen === "exerciseLibrary") root.innerHTML = exerciseLibraryView(state.exerciseCards,state.exerciseCardFilters);
  if (state.screen === "filters") root.innerHTML = filtersView(state, library);
  if (state.screen === "detail") root.innerHTML = detailView(state, currentCard(), library);
  if (state.screen === "trainers") root.innerHTML = trainersView(state);
  if (state.screen === "profile") root.innerHTML = profileView(state);
  if (state.screen === "plan") renderPlan();
  if (state.screen === "workout") renderWorkout();
  if (state.screen === "progress") root.innerHTML = progressView(state, library, exactTrainingVolume);
  if (state.screen === "coach") renderCoach();
}

function renderOnboarding() {
  $(".topbar").hidden = true;
  $(".bottom-nav").hidden = true;
  const step = state.onboardingStep;
  const draft = state.profileDraft || {
    name: "",
    age: "",
    height: "",
    weight: "",
    sex: "unspecified",
    goal: "",
    focus: "balanced",
    level: "beginner",
    daysPerWeek: 3,
    duration: 45,
    trainingLocation: "gym",
    equipment: ["bodyweight"],
    trainingDays: [0, 2, 4]
  };
  state.profileDraft = draft;

  if (step === 1) {
    root.innerHTML = `<section class="onboarding">${state.editingProfile ? '<button class="text-button" data-onboarding="cancel">Отмена</button>' : ""}
      <div class="onboarding-top"><div class="brand"><span class="brand-mark">F</span><span><b>FORMA</b><small>AI COACH</small></span></div><span class="step-counter">1 из 3</span></div>
      <div class="onboarding-card glass-panel">
        <p class="eyebrow">Начнём с основы</p>
        <h1>Расскажи немного о себе</h1>
        <p class="subtle">Возраст и параметры влияют на стартовую нагрузку. Пол сохраняем как часть профиля, без стереотипных коэффициентов силы.</p>
        <div class="form-grid">
          <div class="field full"><label>Имя</label><input id="name" autocomplete="name" placeholder="Например, Иван" value="${escapeHtml(draft.name)}" /></div>
          <div class="field"><label>Возраст</label><input id="age" inputmode="numeric" placeholder="30" value="${escapeHtml(draft.age)}" /></div>
          <div class="field"><label>Пол</label><select id="sex"><option value="unspecified" ${draft.sex === "unspecified" ? "selected" : ""}>Не указывать</option><option value="female" ${draft.sex === "female" ? "selected" : ""}>Женский</option><option value="male" ${draft.sex === "male" ? "selected" : ""}>Мужской</option></select></div>
          <div class="field"><label>Рост, см</label><input id="height" inputmode="decimal" placeholder="175" value="${escapeHtml(draft.height)}" /></div>
          <div class="field"><label>Вес, кг</label><input id="weight" inputmode="decimal" placeholder="75" value="${escapeHtml(draft.weight)}" /></div>
        </div>
      </div>
      <div class="onboarding-actions single"><button class="primary-button wide" data-onboarding="next">Продолжить ${icons.arrow}</button></div>
    </section>`;
  } else if (step === 2) {
    const options = [
      ["strength", "dumbbell", "Стать сильнее", "Ниже повторения, больше отдыха, прогрессия без форсирования"],
      ["muscle", "arms", "Набрать мышцы", "Объём, диапазоны повторений и double progression"],
      ["fat_loss", "bars", "Снизить вес", "Силовая основа и умеренная плотность работы"],
      ["endurance", "pulse", "Выносливость", "Больше повторений и короче отдых"],
      ["functional", "target", "Функциональная форма", "Устойчивость, односторонняя работа и всё тело"],
      ["posture", "back", "Осанка и спина", "Тяги, лопатки, задняя дельта и контроль корпуса"],
      ["return", "calendar", "Вернуться после перерыва", "Меньше объёма, умеренный RPE, техника прежде нагрузки"],
      ["wellness", "core", "Тонус и самочувствие", "Сбалансированная нагрузка без перегруза"]
    ];
    root.innerHTML = `<section class="onboarding">${state.editingProfile ? '<button class="text-button" data-onboarding="cancel">Отмена</button>' : ""}
      <div class="onboarding-top"><button class="text-button" data-onboarding="back">← Назад</button><span class="step-counter">2 из 3</span></div>
      <div class="onboarding-card glass-panel">
        <p class="eyebrow">Главный ориентир</p>
        <h1>Что сейчас важнее?</h1>
        <p class="subtle">Цель меняет объём, диапазоны повторений, отдых и схему недели — а не просто подпись на карточке.</p>
        <div class="choice-grid">${options.map(([id, glyph, title, text]) => `<button class="choice-card ${draft.goal === id ? "selected" : ""}" data-goal="${id}"><span class="choice-icon">${icon(glyph)}</span><b>${title}</b><small>${text}</small></button>`).join("")}</div>
      </div>
      <div class="onboarding-actions"><button class="secondary-button" data-onboarding="back">Назад</button><button class="primary-button" data-onboarding="next">Продолжить ${icons.arrow}</button></div>
    </section>`;
  } else {
    const locations = [["gym", "Зал", "Проверь наличие оборудования"], ["home", "Дом", "Только отмеченное ниже"], ["mixed", "Дом + зал", "Отметь только доступное для этого плана"]];
    const equipment = Object.entries(equipmentNames);
    const focuses = [["balanced", "Баланс"], ["glutes", "Ягодицы / ноги"], ["upper", "Верх тела"], ["posture", "Спина / осанка"]];
    const dayNames = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
    root.innerHTML = `<section class="onboarding">${state.editingProfile ? '<button class="text-button" data-onboarding="cancel">Отмена</button>' : ""}
      <div class="onboarding-top"><button class="text-button" data-onboarding="back">← Назад</button><span class="step-counter">3 из 3</span></div>
      <div class="onboarding-card glass-panel">
        <p class="eyebrow">Режим тренировок</p>
        <h1>Соберём реальный график</h1>
        <div class="form-grid">
          <div class="field full"><label>Уровень</label><select id="level"><option value="beginner" ${draft.level === "beginner" ? "selected" : ""}>Начинающий</option><option value="intermediate" ${draft.level === "intermediate" ? "selected" : ""}>Средний</option><option value="advanced" ${draft.level === "advanced" ? "selected" : ""}>Продвинутый</option></select></div>
          <div class="field"><label>Дней в неделю</label><select id="days"><option ${draft.daysPerWeek == 2 ? "selected" : ""}>2</option><option ${draft.daysPerWeek == 3 ? "selected" : ""}>3</option><option ${draft.daysPerWeek == 4 ? "selected" : ""}>4</option><option ${draft.daysPerWeek == 5 ? "selected" : ""}>5</option></select></div>
          <div class="field"><label>Минут</label><select id="duration"><option ${draft.duration == 30 ? "selected" : ""}>30</option><option ${draft.duration == 45 ? "selected" : ""}>45</option><option ${draft.duration == 60 ? "selected" : ""}>60</option></select></div>
          <div class="field full"><label>Акцент</label><select id="focus">${focuses.map(([id, label]) => `<option value="${id}" ${draft.focus === id ? "selected" : ""}>${label}</option>`).join("")}</select></div>
        </div>
        <p class="choice-label">Где тренируешься</p>
        <div class="choice-grid compact-grid">${locations.map(([id, title, text]) => `<button class="choice-card ${draft.trainingLocation === id ? "selected" : ""}" data-location="${id}"><span class="choice-icon">◎</span><b>${title}</b><small>${text}</small></button>`).join("")}</div>
        <p class="choice-label">Доступное оборудование</p>
        <div class="choice-grid compact-grid">${equipment.map(([id, title]) => `<button class="choice-card ${draft.equipment.includes(id) ? "selected" : ""}" data-equipment="${id}"><span class="choice-icon">✓</span><b>${title}</b><small>Можно выбрать несколько вариантов</small></button>`).join("")}</div>
        ${draft.equipment.includes("dumbbells")?'<div class="form-grid">'+dumbbellFields(draft,true)+'</div>':""}
        <p class="choice-label">Тренировочные дни <small>выбери ${draft.daysPerWeek}</small></p>
        <div class="day-selector">${dayNames.map((name, index) => `<button class="day-choice ${draft.trainingDays.includes(index) ? "selected" : ""}" data-training-day="${index}">${name}</button>`).join("")}</div>
      </div>
      <div class="onboarding-actions"><button class="secondary-button" data-onboarding="back">Назад</button><button class="primary-button" data-onboarding="finish">Создать план</button></div>
    </section>`;
  }
}

function renderPlan() {
  const plan = state.plan;
  if (!plan) { root.innerHTML = '<section class="v2-page"><h1>Моя программа</h1><p>Сохранённый план недоступен. Можно восстановить её на устройстве без сети.</p><button class="primary-button" data-action="retry-plan">Восстановить план</button></section>'; return; }
  const sessionActive = Boolean(state.activeWorkout);
  const actualWeek = Number(plan.week) || 1;
  const selectedPhase = (plan.weeks || []).find(week => Number(week.week) === state.viewedPlanWeek);
  const selectedWeek = Number(selectedPhase?.week) || actualWeek;
  const viewingCurrent = selectedWeek === actualWeek;
  const currentPhase = viewingCurrent ? phaseForWeek(plan) : selectedPhase;
  const visibleWorkouts = viewingCurrent ? (plan.workouts || []) : (selectedPhase?.workouts || []);
  const exercisePreview = (exercise, dayIndex) => `<button type="button" class="exercise-preview" data-prescription-day="${escapeHtml(dayIndex)}" data-exercise="${escapeHtml(exercise.id)}" aria-label="${escapeHtml(exerciseName(exercise))}"><span class="exercise-preview-art">${exerciseArt(exercise.id,state.trainer,exercise)}</span><b>${escapeHtml(exerciseName(exercise))}</b><small>${exercise.sets} × ${escapeHtml(prescriptionLabel(exercise))} · RPE ${exercise.rpeTarget}</small></button>`;
  const weekDays = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
  const workoutByDay = new Map(visibleWorkouts.map((workout) => [Number(workout.dayIndex), workout]));
  root.innerHTML = `<section class="plan-screen">
    <div class="plan-title-row">
      <div><p class="eyebrow">Персональный цикл ${plan.cycleNumber || 1}</p><h1>План на ${plan.cycleWeeks || 8} недель</h1><p class="subtle">${escapeHtml(plan.summary)}</p></div>
      <span class="cycle-pill">Неделя ${plan.week} из ${plan.cycleWeeks || 8}</span>
    </div>
    ${constraintBanner(plan)}
    <div class="section-head compact"><button type="button" class="secondary-button" data-action="profile-adapt-plan" ${sessionActive?"disabled":""}>Адаптировать к моему оборудованию</button></div>

    <div class="plan-policy-grid">
      <article class="policy-card sport-card"><span class="policy-icon">${icons.spark}</span><div><b>${escapeHtml(currentPhase?.phaseLabel || "Периодизация")}</b><small>RPE ${currentPhase?.rpeTarget ?? "—"} · объём ×${currentPhase?.volumeMultiplier ?? "—"}</small></div></article>
      <article class="policy-card sport-card"><span class="policy-icon warm">${icons.rotate}</span><div><b>Вариации без хаоса</b><small>Движения меняются блоками, паттерны и прогресс сохраняются</small></div></article>
    </div>

    <div class="phase-strip" role="group" aria-label="Просмотр недель программы">${(plan.weeks || []).map((week) => {
      const number = Number(week.week);
      return `<button type="button" class="phase-node ${number === selectedWeek ? "active" : ""} ${number < actualWeek ? "done" : ""}" aria-pressed="${number === selectedWeek}" ${number === actualWeek ? 'aria-current="step"' : ""} data-plan-week="${number}"><b>${number}</b><small>${escapeHtml(week.phaseLabel)}</small></button>`;
    }).join("")}</div>

    <div class="section-head compact"><div><p class="eyebrow">${escapeHtml(plan.schemeLabel || "Схема")}</p><h2>${viewingCurrent ? "Эта неделя" : `Неделя ${selectedWeek} · просмотр`}</h2></div><span class="rotation-badge">${escapeHtml(currentPhase?.phaseLabel || "Фаза")}</span></div>
    ${viewingCurrent ? "" : '<p class="subtle plan-preview-notice">Просмотр не меняет текущую неделю и не запускает тренировки.</p>'}

    ${visibleWorkouts.map((workout) => {
      const canStart = viewingCurrent && workout.status === "today";
      const extra = Math.max(0, workout.exercises.length - 4);
      return `<article class="plan-card premium-card ${canStart ? "today" : ""}" id="plan-day-${Number(workout.dayIndex)}" tabindex="-1">
        <div class="plan-card-head"><div><div class="day-title"><span class="day-badge">${escapeHtml(workout.dayName)}</span><h3>${escapeHtml(workout.title)}</h3><span class="duration-pill">${workout.duration} мин</span>${workout.coverage?.status === "limited" ? '<span class="workout-constraint">ограничено</span>' : ""}</div><p class="subtle">${escapeHtml(workout.focus)}</p></div><span class="workout-state ${viewingCurrent ? workout.status : "planned"}">${viewingCurrent && workout.status === "done" ? icons.check : workout.exercises.length}</span></div>
        <div class="exercise-preview-row">${workout.exercises.slice(0,4).map(exercise => exercisePreview(exercise,workout.dayIndex)).join("")}</div>
        ${extra ? `<details class="plan-extra"><summary>Ещё: +${extra}</summary><div class="exercise-preview-row">${workout.exercises.slice(4).map(exercise => exercisePreview(exercise,workout.dayIndex)).join("")}</div></details>` : ""}
        <div class="plan-card-footer"><span>Упражнений: ${workout.exercises.length}</span>${canStart ? `<button type="button" class="start-inline" data-action="start-workout">${icons.play} ${sessionActive ? "Продолжить" : "Начать"}</button>` : `<span class="focus-label">${escapeHtml(workout.phaseLabel || "")}</span>`}</div>
      </article>`;
    }).join("")}
    ${visibleWorkouts.length ? "" : '<p class="subtle">Тренировки для этой недели недоступны.</p>'}

    <div class="section-head compact"><div><p class="eyebrow">Расписание недели</p><h2>Ритм и восстановление</h2></div></div>
    <div class="schedule-grid">${weekDays.map((dayName, dayIndex) => {
      const workout = workoutByDay.get(dayIndex);
      return workout
        ? `<button type="button" class="schedule-day training" data-plan-day="${dayIndex}" aria-controls="plan-day-${dayIndex}"><b>${dayName}</b><span>${escapeHtml(workout.title)}</span></button>`
        : `<div class="schedule-day rest"><b>${dayName}</b><span>Отдых</span></div>`;
    }).join("")}</div>

    <article class="analysis-card premium-card"><span class="analysis-state">Персональный подбор</span><h3>Как устроена программа</h3><p class="subtle">Упражнения подбираются по целям, уровню и доступному оборудованию. Если подходящего варианта нет, программа укажет ограничение.</p></article>
  </section>`;
}

function refreshSessionLoadFields(workout) {
  if (!workout?.exercises?.length) return;
  const card = state.catalog.find(item => item.id === workout.catalogId);
  const original = card ? catalogWorkout(card, exerciseMap()).exercises : [];
  for (const exercise of workout.exercises) {
    let equipment = exercise.equipmentUsed;
    if (!equipment?.length && card && !exercise.replacedFrom) equipment = original.find(item=>item.id===exercise.id)?.equipmentUsed;
    if (equipment?.length) Object.assign(exercise, exerciseLoadFields(equipment,exercise.unit === "сек.",exercise.id));
  }
}

function unfinishedWorkoutCopy(entries) {
  const total = entries.reduce((n,e)=>n+(e.sets || []).length,0);
  const done = entries.reduce((n,e)=>n+(e.sets || []).filter(s=>s.done === true).length,0);
  const missing = entries.filter(e=>!e.sets?.length || e.sets.some(s=>s.done !== true));
  return '<p>Отмечено '+done+' из '+total+' подходов. Нагрузку по незавершённой тренировке не пересчитываю.</p>'
    + '<ul class="v2-muscles">'+missing.map(e=>'<li><b>'+escapeHtml(e.name)+'</b>: '
      +(e.sets || []).filter(s=>s.done === true).length+' из '+(e.sets || []).length+' подходов.</li>').join('')+'</ul>';
}

function initActiveWorkout(selectedWorkout) {
  if (state.activeWorkout) return;
  const source = structuredClone(selectedWorkout || getTodayWorkout());
  if (!source?.exercises?.length) return;
  refreshSessionLoadFields(source);
  source.exercises.forEach((exercise) => {
    exercise.setLogs = Array.from({ length: exercise.sets }, (_, index) => ({
      set: index + 1,
      weight: exercise.plannedWeight || exercise.suggestedWeight || "",
      reps: exercise.repRange?.min || parseInt(exercise.target, 10) || 10,
      done: false
    }));
    exercise.rpe = null;
    exercise.rpeRecorded = false;
    exercise.pain = 0;
  });
  state.activeWorkout = source;
  state.workoutIndex = 0;
  state.holdTimer = null;
  state.workoutClock = startWorkoutClock(performance.now());
  state.restTimer = null;
  saveState();
}

function renderWorkout() {
  clearInterval(state.timerId);
  $(".bottom-nav").hidden = true;
  $("#app").classList.add("workout-mode");
  initActiveWorkout();
  if (!state.activeWorkout) {
    root.innerHTML = `<div class="empty-state premium-card"><div class="emoji">🌿</div><h2>Сегодня восстановление</h2><p class="subtle">В плане пока нет активной тренировки.</p></div>`;
    return;
  }
  const workout = state.activeWorkout;
  const exercise = workout.exercises[state.workoutIndex];
  if (state.holdTimer&&state.holdTimer.exerciseId!==exercise.id)state.holdTimer=null;
  if (state.restTimer && state.restTimer.exerciseId !== exercise.id) clearRestTimer({ persist: false });
  const loadKind = recordedLoadKind(exercise);
  const loadEditable = exercise.loadMode === "external";
  const loadLabel = loadKind === "resistance" ? "Сопротивление" : "Вес";
  const kgPerDumbbell = loadEditable && exercise.unit === "сек." && exercise.equipmentUsed?.includes("dumbbells");
  const loadHeading = loadEditable ? `${loadLabel}, кг` : "Нагрузка";
  const allSets = workout.exercises.flatMap(e => e.setLogs);
  const progress = (allSets.filter(item => item.done).length / Math.max(1, allSets.length)) * 100;
  const next = workout.exercises[state.workoutIndex + 1];
  const pendingIndex = exercise.setLogs.findIndex(set => !set.done);
  const preferred = state.catalog.find(c => c.id === workout.catalogId);
  const match = exercisePicture(exercise.id, workout.trainerId || state.trainer, preferred, exercise);
  const name = escapeHtml(exerciseName(exercise));
  const art = match
    ? `<button class="current-art exercise-art-frame" data-art-contract="exercise-3x2" data-exercise="${exercise.id}" aria-label="Полное фото и техника: ${name}">${photo(match, true)}</button>`
    : "";
  root.innerHTML = `<section class="workout-screen compact-session">
    <header class="v2-session-head"><button class="v2-ico" data-action="exit-workout" aria-label="Выйти из тренировки">${icon("arrow")}</button><div class="compact-session-heading"><b>Тренировка</b><small>${state.workoutIndex + 1} из ${workout.exercises.length}</small></div>${workoutTimerMarkup()}<div class="lg-session-end"><button class="text-button" data-action="request-finish-workout">Завершить</button></div></header>
    <progress class="v2-session-progress" max="100" value="${progress}" aria-label="Прогресс тренировки"></progress>
    ${workoutTimerNotice()}
    <article class="current-exercise premium-card">
      <div class="compact-exercise-intro${match ? " has-thumbnail" : ""}">
        <div><h1>${name}</h1><p class="subtle v2-target">${escapeHtml(prescriptionLabel(exercise))}</p></div>
        ${art}
      </div>
      <p class="compact-set-caption">${pendingIndex >= 0 ? `Текущий подход: ${pendingIndex + 1} из ${exercise.setLogs.length}` : "Все подходы отмечены"}</p>
      ${exercise.formVariant === "pause" ? '<p class="subtle v2-target">В оставшихся подходах: пауза 1–2 сек. в комфортной глубине.</p>' : ""}
      <div class="sets-grid"><span class="label">Сет</span><span class="label">${loadHeading}</span><span class="label">${exercise.unit === "сек." ? "Время" : "Повт."}</span><span class="label">Готово</span>
        ${exercise.setLogs.map((set, index) => `<span class="set-index${index === pendingIndex ? " is-current" : ""}">${index + 1}</span><input class="set-input" inputmode="decimal" data-set-weight="${index}" value="${escapeHtml(set.weight)}" placeholder="—" ${loadEditable ? "" : "disabled"} aria-label="${loadEditable ? `${loadLabel} подхода ${index+1}, кг${kgPerDumbbell ? " на одну гантель" : ""}` : `Внешний вес не записывается в подходе ${index+1}`}"/><input class="set-input" inputmode="numeric" data-set-reps="${index}" value="${escapeHtml(set.reps)}" ${exercise.unit==="сек."&&exercise.perSide&&state.holdTimer?.exerciseId===exercise.id&&state.holdTimer.setIndex===index?"readonly":""} aria-label="${exercise.unit === "сек." ? (exercise.perSide ? "Время на сторону" : "Время") : "Повторения"} подхода ${index+1}"/><button class="set-check ${set.done ? "done" : ""}" data-set-done="${index}" aria-pressed="${set.done}" aria-label="Отметить подход ${index+1}">${icons.check}</button>`).join("")}
      </div>
      ${restTimerMarkup(exercise)}${holdTimerMarkup(exercise)}
      <div class="compact-workout-tools">
        <button class="secondary-button" data-exercise="${exercise.id}">${icon("info")} Техника</button>
        <button class="replace-button" data-action="open-replacement">${icons.rotate}<span>Заменить</span></button>
      </div>
      <div class="set-management"><button class="add-set-button" data-action="add-set">${icons.plus}<span>Добавить сет</span></button><button class="remove-set-button" data-action="remove-set" ${exercise.setLogs.length <= 1 ? "disabled" : ""}><span>−</span> Удалить последний</button></div>
      <div class="effort-grid"><div class="field"><label>Тяжесть, RPE</label><select id="rpe"><option value="" ${recordedRpe(exercise) === null ? "selected" : ""}>Не указано</option>${[1,2,3,4,5,6,7,8,9,10].map((value) => `<option value="${value}" ${recordedRpe(exercise) === value ? "selected" : ""}>${value} — ${rpeLabel(value)}</option>`).join("")}</select></div><div class="field"><label>Боль, 0–10</label><select id="pain">${[0,1,2,3,4,5,6,7,8,9,10].map((value) => `<option value="${value}" ${exercise.pain == value ? "selected" : ""}>${value} — ${painLabel(value)}</option>`).join("")}</select></div></div>
      <div id="painGuidance">${painGuidanceMarkup(exercise.pain, exercise.id)}</div>
      <details class="compact-workout-details"><summary>Детали упражнения</summary>
        <div class="exercise-meta-row"><span class="muscle-pill">${escapeHtml(exercise.muscle)}</span><button class="rest-setting-button" data-action="edit-rest">Отдых ${exercise.rest} сек. · изменить</button></div>
        ${workoutInsightMarkup(exercise)}
        ${next ? `<p class="subtle">Далее: ${escapeHtml(exerciseName(next))}</p>` : ""}
      </details>
      <div class="workout-actions"><button class="secondary-button" data-action="prev-exercise" ${state.workoutIndex === 0 ? "disabled" : ""}>Назад</button><button class="primary-button" data-action="next-exercise">${state.workoutIndex === workout.exercises.length - 1 ? "Завершить" : "Следующее"} ${icons.arrow}</button></div>
    </article>
  </section>`;
  state.timerId = setInterval(() => {
    reflectWorkoutClock();
    updateRestTimerUi();
    paintHoldTimer();
  }, 50);
  updateRestTimerUi();
}

function exactTrainingVolume(log) {
  if (!log?.entries?.length) return null;
  let hasSetData = false;
  let volume = 0;
  for (const entry of log.entries) {
    if (!Array.isArray(entry.sets) || entry.unit !== "кг") continue;
    hasSetData = true;
    for (const set of entry.sets) {
      if (set.done === false) continue;
      volume += (Number(set.weight) || 0) * (Number(set.reps) || 0);
    }
  }
  return hasSetData ? Math.round(volume) : null;
}

function renderCoach() {
  root.innerHTML = `<section class="chat"><p class="eyebrow">Персональный помощник</p><h1>ИИ-тренер</h1>
    <div class="coach-intro glass-panel"><div class="coach-orb"><svg viewBox="0 0 24 24"><path d="M8 11a4 4 0 1 1 8 0v2a4 4 0 1 1-8 0Z"/><path d="M5 12H3m18 0h-2M12 3V1M7 19l-2 2m12-2 2 2"/></svg></div><div><h3>Локальный режим</h3><p>Помощник отвечает на устройстве; подключение не требуется</p></div></div>
    <div class="quick-prompts"><button class="prompt-chip">Когда увеличить вес?</button><button class="prompt-chip">Чем заменить упражнение?</button><button class="prompt-chip">Сегодня мало энергии</button></div>
    <div class="messages" id="messages">${state.messages.map((message) => `<div class="message ${message.role}" ${message.emergency?'role="alert"':""}>${escapeHtml(message.text)}</div>`).join("")}</div>
    <form class="chat-composer glass-panel" id="coachForm"><textarea id="coachInput" rows="1" placeholder="Напиши, что чувствуешь…"></textarea><button class="send-button" aria-label="Отправить"><svg viewBox="0 0 24 24"><path d="m5 12 14-8-4 16-3-6-7-2Z"/><path d="m12 14 7-10"/></svg></button></form>
  </section>`;
  requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
}

function openExercise(id, dayIndex) {
  const preferred = state.screen === "detail" ? currentCard()
    : state.screen === "workout" ? state.catalog.find(c => c.id === state.activeWorkout?.catalogId) : null;
  const actualWeek = state.plan?.week;
  const shownWeek = state.viewedPlanWeek && state.viewedPlanWeek !== actualWeek
    ? phaseForWeek(state.plan,state.viewedPlanWeek)?.workouts : state.plan?.workouts;
  const planExercises = dayIndex == null ? (shownWeek || []).flatMap(w => w.exercises)
    : (shownWeek || []).find(w => String(w.dayIndex) === dayIndex)?.exercises || [];
  const current = state.activeWorkout?.exercises?.[state.workoutIndex];
  const prescription = state.screen === "workout" && current?.id === id ? current
    : state.screen === "plan" ? planExercises.find(e => e.id === id)
    : state.screen === "detail" && preferred ? catalogWorkout(preferred, exerciseMap()).exercises.find(e => e.id === id) : null;
  const card = state.exerciseCards.find(c=>c.id===id);
  if (card) {
    const active = document.activeElement;
    const trainer = state.screen==="exerciseLibrary" ? null : preferred?.trainerId || (state.screen==="workout" ? state.activeWorkout?.trainerId : null) || state.trainer;
    const variant=photoVariant(id,prescription);
    const picture=exercisePicture(id,trainer,preferred,prescription);
    const shown={...card,trainerId:picture?.trainerId||null,illustration:picture,
      ...(variant?{equipmentOptions:[["none"]],additionalPhotos:picture?.additionalPhotos||[]}:{ }),review:picture?null:card.review || "Нет сверенного фото для этого тренера."};
    modalRoot.innerHTML = exerciseCardView(shown,state.screen==="workout",state.catalog.filter(c=>c.exercises.some(e=>e.exerciseId===id)).length,state.exercises.find(e=>e.id===id),prescription);
    modalRoot.dataset.exerciseDialog = id;
    modalRoot.querySelector(".close-button")?.focus();
    modalRoot.restoreFocus = active;
    return;
  }
  const exercise = state.exercises.find((item) => item.id === id);
  if (!exercise) return;
  const muscleGroups = exercise.muscleGroups?.length ? exercise.muscleGroups : [exercise.muscle];
  modalRoot.innerHTML = `<div class="modal-backdrop" data-close-modal><section class="bottom-sheet technique-sheet" role="dialog" aria-modal="true" aria-label="Техника ${escapeHtml(exerciseName(exercise))}"><div class="sheet-handle"></div><div class="sheet-head"><div><p class="eyebrow">Техника выполнения</p><h2>${escapeHtml(exerciseName(exercise))}</h2><p class="subtle">${escapeHtml(exercise.muscle)}</p></div><button class="close-button" data-close-modal aria-label="Закрыть">×</button></div>

    <div class="technique-strip">${exercise.cues.map((cue, index) => `<article class="technique-step"><span>${index + 1}</span><p>${escapeHtml(cue)}</p></article>`).join("")}</div>
    <div class="technique-columns">
      <div class="instruction-box muscle-box"><h3>Работающие мышцы</h3><div class="muscle-list">${muscleGroups.map((name, index) => `<span><i class="muscle-dot muscle-${(index % 3) + 1}"></i>${escapeHtml(name)}</span>`).join("")}</div></div>
      <div class="instruction-box recommendation-box"><h3>Рекомендации</h3><div class="recommendation-list"><span>◎ ${escapeHtml(prescriptionLabel(prescription || exercise))}</span><span>◷ Отдых ${escapeHtml(prescription?.rest ?? exercise.rest)} сек.</span><span>↗ Вес — по технике и RPE</span></div></div>
    </div>
    <div class="instruction-box good"><h3>Ключевые моменты</h3><ul class="check-list">${exercise.cues.slice(0,5).map((cue) => `<li>${escapeHtml(cue)}</li>`).join("")}</ul></div>
    <div class="instruction-box bad"><h3>Чего избегать</h3><ul>${exercise.avoid.map((cue) => `<li>${escapeHtml(cue)}</li>`).join("")}</ul></div>
    <div class="safety-note"><b>Безопасная замена:</b> ${escapeHtml(exercise.alternative)}<br><br><b>Важно:</b> ${escapeHtml(exercise.contraindication)}</div>
  </section></div>`;
}

function openProfile() {
  const lastAudit = state.lastAuditReport;
  const lastAuditText = lastAudit
    ? new Date(lastAudit.generatedAt).toLocaleString("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-close-modal><section class="bottom-sheet"><div class="sheet-handle"></div><div class="sheet-head"><div><p class="eyebrow">Профиль</p><h2>${escapeHtml(state.profile.name)}</h2></div><button class="close-button" data-close-modal>×</button></div>
    <article class="profile-card glass-panel" style="margin-top:14px"><div class="form-grid"><div class="field"><label>Рост</label><input value="${state.profile.height} см" disabled></div><div class="field"><label>Вес</label><input value="${state.profile.weight} кг" disabled></div><div class="field"><label>Тренировок</label><input value="${state.profile.daysPerWeek} / нед." disabled></div><div class="field"><label>Длительность</label><input value="${state.profile.duration} мин" disabled></div></div></article>
    <article class="diagnostic-card">
      <div class="diagnostic-card-head"><div><p class="eyebrow">App Audit</p><h3>Диагностика приложения</h3></div><span class="diagnostic-status">JSON</span></div>
      <p>Проверит экраны, workout flow, layout/overflow, touch targets, visual aspect-ratio contracts, CSS rules, exercise assets, PWA/runtime и целостность плана. Личные поля, сообщения и заметки в отчёт не попадают.</p>
      <button class="primary-button wide" data-action="run-app-audit" ${state.auditRunning ? "disabled" : ""}>${state.auditRunning ? "Анализирую…" : "Проверить всё приложение"}</button>
      ${lastAudit ? `<div class="diagnostic-last"><span>Последний отчёт · ${escapeHtml(lastAuditText)}</span><button class="text-button" data-action="save-app-audit">Сохранить JSON</button></div>` : ""}
    </article>
    <button class="secondary-button wide" style="width:100%;margin-top:12px" data-action="reset-app">Сбросить демо-данные</button>
    <p class="subtle" style="margin:14px 4px 0">FORMA AI v${escapeHtml(state.config.version)} · данные хранятся локально на устройстве.</p>
  </section></div>`;
}

function setAuditOverlay(message, detail = "") {
  let overlay = document.querySelector("#auditRunnerOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "auditRunnerOverlay";
    overlay.className = "audit-runner-overlay";
    overlay.innerHTML = `<div class="audit-runner-card"><span class="audit-spinner" aria-hidden="true"></span><div><b id="auditRunnerMessage"></b><small id="auditRunnerDetail"></small></div></div>`;
    document.body.append(overlay);
  }
  $("#auditRunnerMessage", overlay).textContent = message;
  $("#auditRunnerDetail", overlay).textContent = detail;
}

function clearAuditOverlay() {
  document.querySelector("#auditRunnerOverlay")?.remove();
}

function buildVisualTests(visualAudit) {
  const tests = [];
  const broken = visualAudit.visuals.filter((visual) => visual.visualReady && visual.response?.ok === false);
  tests.push({
    id: "visual.assets_resolve",
    status: broken.length ? "fail" : "pass",
    message: broken.length ? "Есть visual assets, которые не отдаются приложением." : "Все заявленные visual assets доступны по HTTP.",
    details: { broken: broken.map((visual) => ({ exerciseId: visual.exerciseId, url: visual.url, response: visual.response })) }
  });

  const undecodable = visualAudit.visuals.filter((visual) => visual.visualReady && (!visual.naturalWidth || !visual.naturalHeight));
  tests.push({
    id: "visual.assets_decode",
    status: undecodable.length ? "fail" : "pass",
    message: undecodable.length ? "Часть visual assets отдаются, но не декодируются как изображения." : "Все готовые visual assets декодируются как изображения.",
    details: { exerciseIds: undecodable.map((visual) => visual.exerciseId) }
  });

  tests.push({
    id: "visual.identity_unique",
    status: visualAudit.duplicates.length ? "fail" : "pass",
    message: visualAudit.duplicates.length ? "Разные упражнения используют один и тот же файл visual asset." : "Побайтно одинаковых visual assets не найдено.",
    details: { duplicateGroups: visualAudit.duplicates }
  });

  tests.push({
    id: "visual.identity_similarity",
    status: visualAudit.similarVisuals?.length ? "warn" : "pass",
    message: visualAudit.similarVisuals?.length ? "Есть visual assets с одинаковой perceptual signature; их стоит проверить на визуальное дублирование." : "Подозрительных perceptual-дубликатов не найдено.",
    details: { similarGroups: visualAudit.similarVisuals || [] }
  });

  const weakSharpness = visualAudit.visuals
    .filter((visual) => Number.isFinite(visual.sharpnessVsMedian) && visual.sharpnessVsMedian < 0.35)
    .map((visual) => ({ exerciseId: visual.exerciseId, sharpnessScore: visual.sharpnessScore, sharpnessVsMedian: visual.sharpnessVsMedian }));
  tests.push({
    id: "visual.relative_sharpness",
    status: weakSharpness.length ? "warn" : "pass",
    message: weakSharpness.length ? "Есть assets с резко меньшей детализацией относительно медианы библиотеки." : "Резких outlier'ов по относительной детализации не найдено.",
    details: { medianSharpness: visualAudit.medianSharpness, outliers: weakSharpness }
  });

  const expectedRatio = 3 / 2;
  const ratioOutliers = visualAudit.visuals
    .filter((visual) => visual.visualReady && Number.isFinite(visual.naturalAspectRatio))
    .map((visual) => ({ ...visual, relativeError: Math.abs(visual.naturalAspectRatio - expectedRatio) / expectedRatio }))
    .filter((visual) => visual.relativeError > 0.02)
    .map((visual) => ({ exerciseId: visual.exerciseId, naturalAspectRatio: visual.naturalAspectRatio, relativeError: Number(visual.relativeError.toFixed(4)) }));
  tests.push({
    id: "visual.standard_aspect_ratio",
    status: ratioOutliers.length ? "warn" : "pass",
    message: ratioOutliers.length ? "Часть готовых exercise assets нарушает стандартный формат 3:2." : "Готовые exercise assets соответствуют стандартному формату 3:2.",
    details: { expectedAspectRatio: expectedRatio, outliers: ratioOutliers }
  });

  const pendingVisuals = visualAudit.visuals
    .filter((visual) => visual.visualReady === false)
    .map((visual) => ({ exerciseId: visual.exerciseId, visualIssue: visual.visualIssue || "visual_pending" }));
  tests.push({
    id: "visual.library_readiness",
    status: pendingVisuals.length ? "warn" : "pass",
    message: pendingVisuals.length ? "В библиотеке есть упражнения с забракованным/не готовым media pack; для них показывается текстовая техника." : "У всей библиотеки готовы visual packs.",
    details: { pending: pendingVisuals }
  });

  return tests;
}

function buildRuntimeTests(runtime) {
  const fatalCount = runtime.errors.length + runtime.rejections.length + runtime.resourceErrors.length;
  return [{
    id: "runtime.no_uncaught_errors",
    status: fatalCount ? "fail" : runtime.console.some((entry) => entry.level === "error") ? "warn" : "pass",
    message: fatalCount ? "Во время сессии зафиксированы uncaught/runtime/resource errors." : "Необработанных runtime ошибок не зафиксировано.",
    details: {
      windowErrors: runtime.errors.length,
      unhandledRejections: runtime.rejections.length,
      resourceErrors: runtime.resourceErrors.length,
      consoleErrors: runtime.console.filter((entry) => entry.level === "error").length,
      consoleWarnings: runtime.console.filter((entry) => entry.level === "warn").length
    }
  }];
}

function buildLayoutTests(snapshots) {
  const issues = snapshots.flatMap((snapshot) => (snapshot.issues || []).map((entry) => ({ ...entry, snapshot: snapshot.label })));
  const failed = issues.filter((entry) => entry.severity === "fail");
  const warnings = issues.filter((entry) => entry.severity === "warn");
  return [{
    id: "layout.no_structural_failures",
    status: failed.length ? "fail" : warnings.length ? "warn" : "pass",
    message: failed.length ? "Найдены структурные layout failures." : warnings.length ? "Структурных падений нет, но есть layout/a11y предупреждения." : "Автоматические layout-проверки не нашли проблем.",
    details: {
      failedCount: failed.length,
      warningCount: warnings.length,
      failedByType: Object.fromEntries([...new Set(failed.map((entry) => entry.id))].map((id) => [id, failed.filter((entry) => entry.id === id).length])),
      warningsByType: Object.fromEntries([...new Set(warnings.map((entry) => entry.id))].map((id) => [id, warnings.filter((entry) => entry.id === id).length]))
    }
  }];
}

function openAuditResult(report) {
  const summary = report.summary;
  const severity = summary.tests.failed || summary.layout.failed || summary.visuals.broken || summary.runtime.errors || summary.runtime.rejections || summary.runtime.resourceErrors
    ? "fail"
    : summary.tests.warnings || summary.layout.warnings || summary.visuals.duplicateGroups
      ? "warn"
      : "pass";
  const labels = { pass: "Чисто", warn: "Есть замечания", fail: "Нужен разбор" };
  modalRoot.innerHTML = `<div class="modal-backdrop" data-close-modal><section class="bottom-sheet audit-result-sheet"><div class="sheet-handle"></div>
    <div class="sheet-head"><div><p class="eyebrow">App Audit завершён</p><h2>${labels[severity]}</h2><p class="subtle">Отчёт содержит DOM geometry, computed CSS, matched rules и технические данные без имени, сообщений и заметок.</p></div><button class="close-button" data-close-modal aria-label="Закрыть">×</button></div>
    <div class="audit-summary-grid">
      <div><b>${summary.layout.snapshots}</b><small>снимков DOM</small></div>
      <div><b>${summary.layout.failed}</b><small>layout fail</small></div>
      <div><b>${summary.layout.warnings}</b><small>warning</small></div>
      <div><b>${summary.visuals.duplicateGroups}</b><small>visual duplicates</small></div>
    </div>
    <div class="audit-result-list">
      ${(report.tests || []).filter((test) => test.status !== "pass").slice(0, 8).map((test) => `<div class="audit-result-row ${test.status}"><span>${test.status === "fail" ? "!" : "•"}</span><div><b>${escapeHtml(test.id)}</b><small>${escapeHtml(test.message)}</small></div></div>`).join("") || `<div class="audit-result-row pass"><span>✓</span><div><b>Автопроверки зелёные</b><small>JSON всё равно сохраняет geometry и asset metrics для ручного инженерного разбора.</small></div></div>`}
    </div>
    <button class="primary-button wide" data-action="save-app-audit">Сохранить JSON</button>
    <button class="secondary-button wide" style="width:100%;margin-top:10px" data-close-modal>Закрыть</button>
  </section></div>`;
}

async function runFullAppAudit() {
  if (state.auditRunning) return;
  state.auditRunning = true;
  if (state.screen === "workout" && state.activeWorkout) collectCurrentExercise();

  const original = {
    screen: state.screen,
    workoutIndex: state.workoutIndex,
    activeWorkout: state.activeWorkout ? structuredClone(state.activeWorkout) : null,
    workoutClock: state.workoutClock ? { ...state.workoutClock } : null,
    restTimer: state.restTimer ? structuredClone(state.restTimer) : null,
    holdTimer: state.holdTimer ? structuredClone(state.holdTimer) : null,
    scrollY: window.scrollY
  };
  const snapshots = [];

  try {
    modalRoot.innerHTML = "";
    setAuditOverlay("Анализ приложения", "Подготовка среды…");
    const environment = await collectEnvironment(state.config);
    const appState = sanitizeAppState(state);
    const dataTests = auditDataIntegrity({ state, exercises: state.exercises });

    const screens = ["home", "plan", "progress", "coach"];
    for (let index = 0; index < screens.length; index += 1) {
      const screen = screens[index];
      setAuditOverlay("Проверяю интерфейс", `${index + 1}/${screens.length} · ${screen}`);
      state.screen = screen;
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
      snapshots.push(await captureDomSnapshot(`screen:${screen}`, { screen }));
    }

    if (state.plan) {
      state.screen = "workout";
      if (!state.activeWorkout) initActiveWorkout();
      const exercises = state.activeWorkout?.exercises || [];
      for (let index = 0; index < exercises.length; index += 1) {
        const exercise = exercises[index];
        setAuditOverlay("Проверяю тренировку", `${index + 1}/${exercises.length} · ${exercise.name}`);
        state.workoutIndex = index;
        renderWorkout();
        window.scrollTo({ top: 0, behavior: "instant" });
        snapshots.push(await captureDomSnapshot(`workout:${exercise.id}`, {
          screen: "workout",
          exerciseId: exercise.id,
          exerciseIndex: index,
          exerciseCount: exercises.length
        }));

        openExercise(exercise.id);
        snapshots.push(await captureDomSnapshot(`technique:${exercise.id}`, {
          modal: "technique",
          exerciseId: exercise.id
        }, modalRoot));
        closeAppModal();
      }
    }

    state.screen = "home";
    render();
    openProfile();
    snapshots.push(await captureDomSnapshot("modal:profile", { modal: "profile" }, modalRoot));
    modalRoot.innerHTML = "";

    setAuditOverlay("Проверяю visual assets", `${state.exercises.length} упражнений…`);
    const variantImages=state.exerciseCards.flatMap(card=>Object.entries(card.illustrationVariants||{}).flatMap(([key,variant])=>
      [variant,...(variant.additionalPhotos||[])].filter(photo=>photo.src).map((photo,index)=>({id:card.id+":"+key+":"+index,name:card.name,visual:photo.src,visualReady:true}))));
    const visualAudit = await auditExerciseVisuals([...state.exercises,...variantImages]);
    const runtime = runtimeDiagnosticsSnapshot();
    const tests = [
      ...dataTests,
      ...buildVisualTests(visualAudit),
      ...buildLayoutTests(snapshots),
      ...buildRuntimeTests(runtime)
    ];

    const report = {
      schema: "forma.app-audit.v4",
      generatedAt: new Date().toISOString(),
      scope: "full-client-app",
      privacy: {
        redacted: true,
        excluded: ["profile.name", "profile.age", "profile.height", "profile.weight", "messages", "workout notes", "set weights/reps"]
      },
      environment,
      appState,
      tests,
      snapshots,
      visualAudit,
      runtime
    };
    report.summary = summarizeReport(report);
    state.lastAuditReport = report;
    return report;
  } finally {
    clearInterval(state.timerId);
    state.screen = original.screen;
    state.workoutIndex = original.workoutIndex;
    state.activeWorkout = original.activeWorkout;
    state.workoutClock = original.workoutClock;
    state.restTimer = original.restTimer;
    state.holdTimer = original.holdTimer;
    state.auditRunning = false;
    modalRoot.innerHTML = "";
    render();
    window.scrollTo({ top: original.scrollY, behavior: "instant" });
    clearAuditOverlay();
  }
}

function syncScheduleDraftFromForm() {
  const draft = state.profileDraft;
  if (!draft) return;
  draft.level = $("#level")?.value || draft.level;
  draft.daysPerWeek = Number($("#days")?.value || draft.daysPerWeek);
  draft.duration = Number($("#duration")?.value || draft.duration);
  draft.focus = $("#focus")?.value || draft.focus || "balanced";
  draft.dumbbellMode = $("#onboardDumbbellMode")?.value ?? draft.dumbbellMode;
  draft.maxDumbbellKg = $("#onboardDumbbellKg")?.value ?? draft.maxDumbbellKg;
  if (!Array.isArray(draft.trainingDays)) draft.trainingDays = [];
  if (draft.trainingDays.length > draft.daysPerWeek) draft.trainingDays = draft.trainingDays.slice(0, draft.daysPerWeek);
}

async function finishOnboarding() {
  const draft = state.profileDraft;
  syncScheduleDraftFromForm();
  draft.equipment = [...new Set(draft.equipment || [])];
  if (!draft.equipment.includes("bodyweight")) draft.equipment.push("bodyweight");
  if (draft.trainingDays.length !== draft.daysPerWeek) {
    toast(`Выбери ровно ${draft.daysPerWeek} тренировочных дня`);
    return;
  }
  try {
    Object.assign(draft,inventoryDumbbells(draft.equipment,draft.dumbbellMode,draft.maxDumbbellKg));
    const plan = generatePlan(draft);
    if (state.editingProfile && state.plan) copySuggestedWeights(state.plan, plan);
    state.profile = structuredClone(draft);
    state.screen = state.editingProfile ? "profile" : "trainers";
    state.trainerBack = "home";
    state.editingProfile = false;
    state.plan = plan;
    state.onboardingStep = 1;
    $("#avatarText").textContent = (draft.name || "И").trim().charAt(0).toUpperCase();
    saveState();
    if (plan.coverage?.status === "limited") {
      const summary = constraintSummary(plan);
      toast(`План создан с ограничением: ${summary?.missingText || "не все паттерны закрыты"}`);
    } else {
      toast("Персональный цикл готов");
    }
    state.profileDraft = null;
    render();
  } catch (error) {
    toast(error.message);
  }
}

function collectCurrentExercise() {
  if (!state.activeWorkout) return;
  const exercise = state.activeWorkout.exercises[state.workoutIndex];
  $$('[data-set-weight]').forEach((input) => {
    const raw = input.value.trim().replace(",",".");
    const index=Number(input.dataset.setWeight);
    if (!input.disabled && !exercise.setLogs[index]?.done) exercise.setLogs[index].weight = Number.isFinite(Number(raw)) && Number(raw) >= 0 && raw !== "" ? Number(raw) : "";
  });
  $$('[data-set-reps]').forEach((input) => exercise.setLogs[Number(input.dataset.setReps)].reps = Number(input.value) || 0);
  if ($("#pain")) exercise.pain = Number($("#pain").value) || 0;
}

function openReadinessCheck() {
  collectCurrentExercise();
  checkpointActiveWorkout({ pause: true });
  modalRoot.innerHTML = `<div class="modal-backdrop"><section class="bottom-sheet"><div class="sheet-handle"></div><p class="eyebrow">Последний шаг</p><h2>Как ты себя чувствуешь?</h2><p class="subtle">Эти оценки помогают учесть восстановление при выборе следующей нагрузки.</p><div class="form-grid"><div class="field"><label>Сон, 1–10</label><select id="sleepScore">${[1,2,3,4,5,6,7,8,9,10].map(v => `<option ${v===7 ? "selected" : ""}>${v}</option>`).join("")}</select></div><div class="field"><label>Энергия, 1–10</label><select id="energyScore">${[1,2,3,4,5,6,7,8,9,10].map(v => `<option ${v===7 ? "selected" : ""}>${v}</option>`).join("")}</select></div><div class="field full"><label>Настроение, 1–10</label><select id="moodScore">${[1,2,3,4,5,6,7,8,9,10].map(v => `<option ${v===8 ? "selected" : ""}>${v}</option>`).join("")}</select></div><div class="field full"><label>Комментарий</label><input id="workoutNote" placeholder="Например: тяжело дались выпады" /></div></div><button class="primary-button wide" style="margin-top:15px" data-action="submit-readiness">Проанализировать тренировку</button></section></div>`;
}

function applyProgressionToPlan(analysis, plan) {
  const collections = [plan?.workouts || [], ...(plan?.weeks || []).map((week) => week.workouts || [])];
  for (const recommendation of analysis.recommendations || []) {
    if (!recommendation.nextWeight || recommendation.unit !== "кг") continue;
    for (const workouts of collections) {
      for (const workout of workouts) {
        if (workout.status === "done") continue;
        for (const exercise of workout.exercises || []) {
          if (exercise.id !== recommendation.exerciseId) continue;
          exercise.suggestedWeight = constrainPrescriptionLoad(exercise,recommendation.nextWeight);
          exercise.plannedWeight = constrainPrescriptionLoad(exercise,Math.round(recommendation.nextWeight * (exercise.loadMultiplier || 1) * 2) / 2);
        }
      }
    }
  }
}

function activatePlanWeek(week, plan = state.plan) {
  const weekData = phaseForWeek(plan, week);
  if (!weekData) return;
  plan.week = weekData.week;
  plan.workouts = structuredClone(weekData.workouts);
  plan.workouts.forEach((workout, index) => { workout.status = index === 0 ? "today" : "planned"; });
}

async function advancePlanSchedule(plan) {
  const currentIndex = plan?.workouts?.findIndex((workout) => workout.status === "today") ?? -1;
  if (currentIndex < 0) return plan;
  plan.workouts[currentIndex].status = "done";
  if (currentIndex < plan.workouts.length - 1) {
    plan.workouts[currentIndex + 1].status = "today";
    return plan;
  }
  if (plan.week < (plan.cycleWeeks || 8)) {
    activatePlanWeek(plan.week + 1, plan);
    return plan;
  }
  const previousPlan = structuredClone(plan);
  const nextPlan=generatePlan(state.profile,{cycleNumber:(plan.cycleNumber||1)+1});
  copySuggestedWeights(previousPlan, nextPlan);
  return capAdaptedPlan(nextPlan,state.profile?.maxDumbbellKg);
}

async function finishWorkout(readiness = { sleep: 7, energy: 7, mood: 8 }, note = "") {
  collectCurrentExercise();
  const workout = state.activeWorkout;
  const entries = workout.exercises.map((exercise) => ({
    exerciseId: exercise.id,
    name: exerciseName(exercise),
    unit: exercise.unit,
    ...(exercise.unit === "сек." && exercise.perSide ? {perSide:true}: {}),
    equipmentUsed:exercise.equipmentUsed ?? null,
    dumbbellMode:exercise.dumbbellMode ?? null,
    maxDumbbellKg:exercise.maxDumbbellKg ?? null,
    movementPattern: exercise.movementPattern,
    exerciseType: exercise.exerciseType,
    target: exercise.target,
    repRange: exercise.repRange,
    completed: exercise.setLogs.length > 0 && exercise.setLogs.every((set) => set.done),
    sets: exercise.setLogs.map((set) => ({ weight: Number(set.weight) || 0, reps: Number(set.reps) || 0, done: Boolean(set.done), ...(set.formVariant?{formVariant:set.formVariant}:{}) })),
    baseWeight: Number(exercise.suggestedWeight) || 0,
    weight: Math.max(...exercise.setLogs.map((set) => Number(set.weight) || 0)),
    rpe: recordedRpe(exercise),
    rpeRecorded: recordedRpe(exercise) !== null,
    pain: exercise.pain,
    painFlag: exercise.pain >= 5
  }));
  state.workoutClock = pauseWorkoutClock(state.workoutClock, performance.now());
  const id = globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random();
  const log = { id, createdAt: new Date().toISOString(), title: workout.title, phase: workout.phase, catalogId: workout.catalogId,
    duration: workoutClockSeconds(state.workoutClock, performance.now()),
    durationSource: state.workoutClock?.partial ? "partial" : "active",
    entries, readiness, note, pending: true };
  log.status = workoutStatus(log);
  log.pending = log.status === "completed";
  if (log.pending) state.pending.push({id, planId: workout.catalogId ? null : state.plan?.id});
  state.logs.push(log);
  state.activeWorkout = null;
  state.holdTimer = null;
  state.workoutClock = null;
  state.restTimer = null;
  saveState();
  modalRoot.innerHTML = "";
  setScreen("progress");
  if (!log.pending) { profileSheet("Тренировка сохранена не полностью", unfinishedWorkoutCopy(entries)); return; }
  await synchronizePending(false, id);
}

async function synchronizePending(interactive = false, showId = null) {
  if (state.synchronizing || !state.pending.length) return;
  state.synchronizing = true;
  try {
    while (state.pending.length) {
      const {id, planId} = state.pending[0];
      const log = state.logs.find(row => row.id === id);
      if (!log) { state.pending.shift(); saveState(); continue; }
      if (workoutStatus(log) !== "completed") {
        Object.assign(log, {pending:false, status:"incomplete"});
        state.pending.shift(); saveState(); continue;
      }
      const history = state.logs.slice(0, state.logs.indexOf(log)).filter(row => !row.pending && workoutStatus(row) === "completed").slice(-12).map(row => ({ ...row, entries: (row.entries || []).map(entry => ({ ...entry, rpe: recordedRpe(entry) })) }));
      const analysis = analyzeWorkout({entries:log.entries,readiness:log.readiness,history,phase:log.phase,status:log.status,catalogId:log.catalogId});
      const beforeCycle = state.plan?.cycleNumber;
      if (planId && planId === state.plan?.id) {
        const workingPlan = structuredClone(state.plan);
        applyProgressionToPlan(analysis, workingPlan);
        state.plan = capAdaptedPlan(await advancePlanSchedule(workingPlan),state.profile?.maxDumbbellKg);
      }
      Object.assign(log, {pending:false, analysisState:analysis.state, metrics:analysis.metrics});
      analysis.workoutId=log.id;
      state.analyses.push(analysis);
      state.pending.shift();
      saveState();
      $("#networkStatus").innerHTML = banner();
      if (state.screen === "progress") render();
      if (id === showId && state.screen === "progress") {
        const advice = formatWorkoutAdvice(analysis, log);
        profileSheet("Анализ завершён", '<h3>'+escapeHtml(advice.headline)+'</h3><p>'+escapeHtml(advice.summary)+'</p>'
          + (beforeCycle!==state.plan?.cycleNumber ? '<p>Создан новый 8-недельный цикл.</p>' : '')
          + '<div class="analysis-metrics"><div><b>'+analysis.metrics.completion+'%</b><small>выполнено</small></div><div><b>'+(analysis.metrics.avgRpe ?? '—')+'</b><small>средний RPE</small></div><div><b>'+analysis.metrics.readiness+'%</b><small>готовность</small></div></div>'
          + '<h3>Что делать дальше</h3><ul class="v2-muscles">'+advice.recommendations.map(rec=>'<li><b>'+escapeHtml(rec.name)+'</b> · '+escapeHtml(rec.action)+(rec.displayLoad ? ' · '+escapeHtml(rec.displayLoad) : '')+'<p>'+escapeHtml(rec.note)+'</p></li>').join('')+'</ul><p class="safety-note">'+escapeHtml(analysis.safety)+'</p>');
      }
    }
    if (interactive) toast("Анализ журнала обновлён");
  } catch(error) {
    if (interactive || showId) toast("Запись сохранена. Анализ не выполнен: "+error.message);
  } finally {
    state.synchronizing = false;
    $("#networkStatus").innerHTML = banner();
  }
}

function addCoachReply(reply) {
  state.messages.push({role:"ai",text:reply.text,emergency:Boolean(reply.emergency)});
  saveState();
  if (state.screen==="coach") renderCoach();
}

let pendingAdaptation=null;
function showAdaptation(restriction=null) {
  const send=restriction?reply=>addCoachReply({text:reply}):reply=>toast(reply);
  if (state.activeWorkout || state.pending.length) {
    return send("Заверши открытую тренировку или дождись её локального анализа. План и записанные подходы не изменены.");
  }
  const result=restriction
    ?previewDumbbellAdaptation({profile:state.profile,plan:state.plan,restriction,generate:generatePlan})
    :previewPlanUpdate({profile:state.profile,plan:state.plan,generate:generatePlan});
  if (!result) return send("Пока нет плана для адаптации. Сначала создай его из настроек профиля.");
  copySuggestedWeights(state.plan,result.plan);
  pendingAdaptation={...result,planId:state.plan.id,week:state.plan.week};
  const {maxDumbbellKg,dumbbellMode}=result.profile;
  const cap=maxDumbbellKg? `${dumbbellMode==="fixed"?"Фиксированный вес":"Не выше"} ${maxDumbbellKg.toLocaleString("ru-RU")} кг на гантель. `:"";
  const samples=result.changes.slice(0,3).map(c=>c.from+" → "+c.to).join("; ");
  if(restriction)send("Подготовил домашний вариант только с гантелями и собственным весом. "+cap+(samples?samples+". ":"")+"План пока не изменён.");
  profileSheet("Адаптация плана",'<p>'+escapeHtml(cap+'Текущая неделя, выполненные тренировки и журнал сохранятся.')+'</p>'
    +constraintBanner(result.plan)
    +(result.changes.length?'<ul class="v2-muscles">'+result.changes.slice(0,18).map(c=>'<li>'+escapeHtml(c.from)+' → <b>'+escapeHtml(c.to)+'</b></li>').join('')+'</ul>':'')
    +(result.added.length?'<p>В новом варианте: '+escapeHtml(result.added.slice(0,12).join(", "))+'.</p>':'')
    +(result.omitted.length?'<p>Не вошли в новые занятия: '+escapeHtml(result.omitted.slice(0,14).join(", "))+'.</p>':'')
    +(result.hasEmptyWorkout?'<p class="safety-note">Некоторые дни без доступных упражнений. Этот вариант нельзя применить.</p>':'<button class="primary-button wide" data-action="coach-apply-adaptation">Применить к плану</button>')
    +'<button class="secondary-button wide" data-close-modal>Отмена</button>');
}

async function sendCoachMessage(text) {
  const message=text.trim();
  if (!message) return;
  state.messages.push({role:"user",text:message});
  const emergency=emergencyCoachReply(message);
  if (emergency) return addCoachReply(emergency);
  const restriction=dumbbellRestriction(message);
  if (restriction) return showAdaptation(restriction);
  const context={profile:state.profile,plan:state.plan,latestAnalysis:state.analyses.at(-1)||null,latestLog:state.logs.at(-1)||null,activeWorkout:state.activeWorkout,locale:document.documentElement.lang};
  const reply=localCoachReply(message,context);
  // Private fitness data stays on-device in this acceptance build.
  return addCoachReply(reply);
}

function setScreen(screen) {
  if (screen === "plan" && state.screen !== "plan") state.viewedPlanWeek = null;
  state.screen = screen;
  if (screen === "workout") {
    if (!state.activeWorkout && state.pending.some(x => x.planId)) {
      state.screen = "plan"; render(); return toast("Завершаю расчёт предыдущей тренировки");
    }
    initActiveWorkout();
  }
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button, [data-exercise], [data-close-modal]");
  if (!target) return;

  if (target.dataset.screen) return setScreen(target.dataset.screen);
  if (target.dataset.planWeek !== undefined) {
    const week = Number(target.dataset.planWeek);
    if (state.screen !== "plan" || !state.plan?.weeks?.some(item => Number(item.week) === week)) return;
    const scrollLeft = target.parentElement.scrollLeft;
    state.viewedPlanWeek = week;
    renderPlan();
    const selected = $(`[data-plan-week="${week}"]`);
    if (selected) { selected.parentElement.scrollLeft = scrollLeft; selected.focus({preventScroll:true}); }
    return;
  }
  if (target.dataset.planDay !== undefined) {
    const card = document.getElementById(`plan-day-${Number(target.dataset.planDay)}`);
    if (card) { card.focus({preventScroll:true}); card.scrollIntoView({block:"start", behavior:"instant"}); }
    return;
  }
  if (target.dataset.v2TrainerFilter !== undefined) { state.filters.trainer = target.dataset.v2TrainerFilter; render(); return; }
  if (target.dataset.v2ModeFilter !== undefined) { state.filters.mode = target.dataset.v2ModeFilter; render(); return; }
  if (target.dataset.v2DetailTab) { state.detailTab = target.dataset.v2DetailTab; render(); $("[aria-pressed=true][data-v2-detail-tab]")?.focus(); return; }
  if (target.dataset.v2Period) { state.period = target.dataset.v2Period; render(); $("[aria-pressed=true][data-v2-period]")?.focus(); return; }
  if (target.dataset.v2Filter) { const [key,value] = target.dataset.v2Filter.split(":"); state.filterDraft[key] = value; render(); $("[aria-pressed=true][data-v2-filter='" + target.dataset.v2Filter + "']")?.focus(); return; }
  if (target.dataset.restPreset) {
    const input = $("#restSeconds");
    if (input) input.value = target.dataset.restPreset;
    return;
  }
  if (target.dataset.replacementId) return applySessionReplacement(target.dataset.replacementId);
  if (target.dataset.replacementVariant==="pause") return applySquatPause();
  if (target.dataset.exercise) return openExercise(target.dataset.exercise, target.dataset.prescriptionDay);
  if (target.hasAttribute("data-close-modal")) {
    pendingAdaptation=null;
    if (event.target === target || target.matches("button")) closeAppModal();
    return;
  }
  if (target.dataset.goal) {
    state.profileDraft.goal = target.dataset.goal;
    renderOnboarding();
    return;
  }
  if (target.dataset.location) {
    syncScheduleDraftFromForm();
    const id = target.dataset.location;
    state.profileDraft.trainingLocation = id;
    renderOnboarding();
    return;
  }
  if (target.dataset.equipment) {
    syncScheduleDraftFromForm();
    const id = target.dataset.equipment;
    if (id === "bodyweight" && state.profileDraft.equipment.includes(id)) return toast("Собственный вес всегда доступен как безопасный fallback");
    state.profileDraft.equipment = state.profileDraft.equipment.includes(id)
      ? state.profileDraft.equipment.filter((item) => item !== id)
      : [...state.profileDraft.equipment, id];
    renderOnboarding();
    return;
  }
  if (target.dataset.trainingDay !== undefined) {
    syncScheduleDraftFromForm();
    const day = Number(target.dataset.trainingDay);
    const days = state.profileDraft.trainingDays || [];
    if (days.includes(day)) state.profileDraft.trainingDays = days.filter((item) => item !== day);
    else if (days.length < state.profileDraft.daysPerWeek) state.profileDraft.trainingDays = [...days, day].sort((a, b) => a - b);
    else return toast(`Можно выбрать ${state.profileDraft.daysPerWeek} тренировочных дня`);
    renderOnboarding();
    return;
  }
  if (target.dataset.onboarding === "next") {
    if (state.onboardingStep === 1) {
      const fields = ["name", "age", "height", "weight"];
      fields.forEach((id) => { state.profileDraft[id] = $("#" + id)?.value.trim() || ""; });
      state.profileDraft.sex = $("#sex")?.value || "unspecified";
      const valid = state.profileDraft.name && Number(state.profileDraft.age) >= 14 && Number(state.profileDraft.age) <= 90 && Number(state.profileDraft.height) >= 120 && Number(state.profileDraft.weight) >= 30;
      if (!valid) { fields.forEach((id) => $("#" + id)?.classList.toggle("invalid", !state.profileDraft[id])); toast("Заполни основные параметры"); return; }
    }
    if (state.onboardingStep === 2 && !state.profileDraft.goal) return toast("Выбери основную цель");
    state.onboardingStep += 1; renderOnboarding(); return;
  }
  if (target.dataset.onboarding === "cancel") { state.editingProfile = false; state.onboardingStep = 1; state.profileDraft = null; return setScreen("profile"); }
  if (target.dataset.onboarding === "back") { state.onboardingStep = Math.max(1, state.onboardingStep - 1); renderOnboarding(); return; }
  if (target.dataset.onboarding === "finish") { target.disabled = true; try { await finishOnboarding(); } finally { target.disabled = false; } return; }

  if (target.dataset.setDone !== undefined) {
    collectCurrentExercise();
    const index = Number(target.dataset.setDone);
    const exercise = state.activeWorkout.exercises[state.workoutIndex];
    const set=exercise.setLogs[index];
    if(!set)return;
    const timer=state.holdTimer;
    if(!set.done&&exercise.unit==="сек."&&exercise.perSide&&timer?.exerciseId===exercise.id&&timer.setIndex===index&&
        (intervalSide(timer,true)!==2 || holdRemaining(timer)>0))return toast("Заверши отсчёт на обеих сторонах или сбрось таймер для ручной отметки.");
    if(!set.done&&exercise.equipmentUsed?.includes("dumbbells")&&exercise.maxDumbbellKg){
      const entered=Number(set.weight);
      if(exercise.dumbbellMode==="fixed"&&entered!==exercise.maxDumbbellKg)return toast(`В профиле указано ${exercise.maxDumbbellKg} кг на одну гантель. Проверь вес перед отметкой.`);
      if(entered>exercise.maxDumbbellKg||entered<0)return toast(`Вес не соответствует доступным гантелям (до ${exercise.maxDumbbellKg} кг на одну).`);
    }
    set.done = !set.done;
    if (exercise.setLogs[index].done) { if(state.holdTimer?.setIndex===index)state.holdTimer=null; startRestTimer(exercise, index); }
    else if (state.restTimer?.exerciseId === exercise.id && state.restTimer?.setIndex === index) clearRestTimer({ persist: false });
    saveState();
    renderWorkout();
    return;
  }

  const action = target.dataset.action;
  if (action === "go-profile") return setScreen("profile");
  if (action === "go-catalog") return setScreen("catalog");
  if (action === "go-exercise-library") return setScreen("exerciseLibrary");
  if (action === "exercise-filters-reset") { state.exerciseCardFilters = exerciseFilters(); render(); $("#exerciseCardSearch")?.focus(); return; }
  if (action === "workouts-by-exercise") { state.filters = {...defaultFilters(),exerciseId:target.dataset.id}; closeAppModal(); return setScreen("catalog"); }
  if (action === "clear-workout-exercise") { state.filters.exerciseId=""; render(); return; }
  if (action === "go-progress") return setScreen("progress");
  if (action === "go-coach") return setScreen("coach");
  if (action === "go-trainers") { state.trainerBack = state.screen; return setScreen("trainers"); }
  if (action === "trainer-select" && ["ivan","diana"].includes(target.dataset.id)) { state.trainer = target.dataset.id; saveState(); render(); $('[data-action="trainer-select"][aria-pressed="true"]')?.focus(); return; }
  if (action === "trainer-done" || action === "trainer-back") return setScreen(state.trainerBack || "home");
  if (action === "go-filters") { state.filterDraft = {...state.filters}; return setScreen("filters"); }
  if (action === "filters-reset") { state.filterDraft = {...state.filterDraft, muscle:"", difficulty:"", equipment:""}; render(); return; }
  if (action === "filters-apply") { state.filters = {...state.filterDraft}; return setScreen("catalog"); }
  if (action === "catalog-search") { state.showSearch = true; $("#catalogSearch").hidden = false; $("#catalogQuery").focus(); return; }
  if (action === "search-clear") { state.filters.query = ""; $("#catalogQuery").value = ""; $("#catalogQuery").focus(); $("#catalogResults").innerHTML = catalogResults(state, exerciseMap()); return; }
  if (action === "catalog-open") { state.selectedCard = target.dataset.id; state.detailTab = "overview"; return setScreen("detail"); }
  if (action === "catalog-save") {
    const id = target.dataset.id;
    state.saved = state.saved.includes(id) ? state.saved.filter(x => x !== id) : [...state.saved,id];
    saveState(); render(); $(`[data-action="catalog-save"][data-id="${id}"]`)?.focus(); return;
  }
  if (action === "catalog-start") {
    const card = currentCard();
    if (!card || (state.activeWorkout && state.activeWorkout.catalogId !== card.id)) return;
    try { initActiveWorkout(catalogWorkout(card, exerciseMap())); return setScreen("workout"); }
    catch(error) { return toast(error.message); }
  }
  if (action === "profile-info") return profileSheet("Мои данные", '<p>Рост: '+escapeHtml(state.profile.height)+' см · Вес: '+escapeHtml(state.profile.weight)+' кг</p><p>Тренировок: '+escapeHtml(state.profile.daysPerWeek)+' в неделю · '+escapeHtml(state.profile.duration)+' мин</p><button class="secondary-button" data-action="profile-edit">Редактировать</button>');
  if (action === "profile-goals") return profileSheet("Цели", '<p>'+escapeHtml(state.plan?.goalLabel || "Цель в профиле")+'</p><button class="secondary-button" data-action="profile-edit">Изменить цель и расписание</button>');
  if (action === "profile-edit") return openProfileEditor();
  if (action === "profile-adapt-plan") return showAdaptation();
  if (action === "coach-apply-adaptation") {
    if (!pendingAdaptation || pendingAdaptation.hasEmptyWorkout || state.activeWorkout || state.pending.length ||
        pendingAdaptation.planId!==state.plan?.id || pendingAdaptation.week!==state.plan?.week) return toast("План изменился. Запроси новый предварительный просмотр.");
    state.profile=pendingAdaptation.profile;state.plan=pendingAdaptation.plan;pendingAdaptation=null;
    modalRoot.innerHTML="";saveState();render();toast("Изменения применены к оставшимся тренировкам");return;
  }
  if (action === "profile-about") return openProfile();
  if (action === "profile-settings") return profileSettings();
  if (action === "cache-catalog") return cacheCatalog(target);
  if (action === "sync-pending") return synchronizePending(true);
  if (action === "retry-plan") { try { await ensureCurrentPlanSchema(); render(); } catch(error) { toast(error.message); } return; }
  if (action === "toggle-hold") {
    const exercise=state.activeWorkout?.exercises[state.workoutIndex];
    if(exercise?.unit!=="сек.")return;
    collectCurrentExercise();
    const old=state.holdTimer;
    if(!old || holdRemaining(old)===0){
      if(restRemainingSeconds()>0)return;
      const i=timedSet(exercise);if(i<0)return;
      const previous=old?.exerciseId===exercise.id&&old.setIndex===i?old:null;
      const seconds=Number(exercise.setLogs[i].reps)||exercise.repRange?.min||20;
      state.holdTimer=startSetInterval({exerciseId:exercise.id,setIndex:i,seconds,perSide:exercise.perSide,previous},Date.now());
    } else if(old.pausedMs!=null){
      old.until=Date.now()+old.pausedMs;old.pausedMs=null;
    } else old.pausedMs=holdRemaining(old);
    saveState();renderWorkout();return;
  }
  if (action === "reset-hold") { collectCurrentExercise();state.holdTimer=null;saveState();return renderWorkout(); }
  if (action === "rest-pause") {
    if (!state.restTimer || !restRemainingSeconds()) return;
    if (state.restTimer.pausedMs != null) {
      state.restTimer.until = Date.now() + state.restTimer.pausedMs;
      delete state.restTimer.pausedMs;
    } else state.restTimer.pausedMs = Math.max(0, state.restTimer.until - Date.now());
    saveState(); renderWorkout(); return;
  }
  if (action === "open-replacement") return openReplacement();
  if (action === "edit-rest") return openRestEditor();
  if (action === "save-rest") return saveRestEditor();
  if (action === "rest-add") {
    if (!state.restTimer) return;
    state.restTimer.duration = Math.max(restRemainingSeconds(), state.restTimer.duration) + 15;
    if (state.restTimer.pausedMs != null) state.restTimer.pausedMs += 15_000;
    else state.restTimer.until = Math.max(Date.now(), Number(state.restTimer.until) || Date.now()) + 15_000;
    state.restTimer.notified = false;
    saveState();
    renderWorkout();
    return;
  }
  if (action === "rest-skip") {
    clearRestTimer();
    renderWorkout();
    return;
  }
  if (action === "add-set") {
    collectCurrentExercise();
    const exercise = state.activeWorkout?.exercises?.[state.workoutIndex];
    if (!exercise) return;
    const result = addSetLog(exercise);
    if(result.added&&exercise.formVariant==="pause")exercise.setLogs.at(-1).formVariant="pause";
    if (!result.added) return toast(result.reason === "max_sets" ? "Максимум 10 сетов на упражнение" : "Не удалось добавить сет");
    saveState();
    renderWorkout();
    return;
  }
  if (action === "remove-set") {
    collectCurrentExercise();
    const exercise = state.activeWorkout?.exercises?.[state.workoutIndex];
    if (!exercise) return;
    const result = removeLastSetLog(exercise);
    if (!result.removed) return toast(result.reason === "min_sets" ? "Оставь хотя бы один рабочий сет" : "Не удалось удалить сет");
    if (state.restTimer?.exerciseId === exercise.id && Number(state.restTimer.setIndex) >= exercise.setLogs.length) clearRestTimer({ persist: false });
    saveState();
    renderWorkout();
    return;
  }
  if (action === "exit-workout") { collectCurrentExercise(); saveState(); if (state.activeWorkout?.catalogId) { state.selectedCard = state.activeWorkout.catalogId; return setScreen("detail"); } return setScreen("plan"); }
  if (action === "home") return setScreen("home");
  if (action === "profile") return openProfile();
  if (action === "run-app-audit") {
    try {
      const report = await runFullAppAudit();
      openAuditResult(report);
    } catch (error) {
      console.error("App audit failed", error);
      toast(`Диагностика не завершена: ${error.message || "неизвестная ошибка"}`);
    }
    return;
  }
  if (action === "save-app-audit") {
    if (!state.lastAuditReport) return toast("Сначала запусти диагностику");
    const filename = downloadAuditJson(state.lastAuditReport);
    toast(`Сохранён ${filename}`);
    return;
  }
  if (action === "plan") return setScreen("plan");
  if (action === "start-workout" || action === "resume-session") {
    const next=getTodayWorkout();
    if(!state.activeWorkout&&next?.exercises?.some(item=>{
      const meta=exerciseMap().get(item.id);
      return !meta || !canPerformExercise(meta,state.profile) ||
        (item.equipmentUsed?.includes("dumbbells")&&state.profile?.dumbbellMode==="fixed"&&item.plannedWeight!==state.profile.maxDumbbellKg) ||
        (item.equipmentUsed?.includes("dumbbells")&&state.profile?.maxDumbbellKg&&item.plannedWeight>state.profile.maxDumbbellKg);
    }))return showAdaptation();
    return setScreen("workout");
  }
  if (action === "toggle-workout-clock") {
    if (!state.activeWorkout || document.visibilityState === "hidden") return;
    if (workoutClockPaused()) {
      state.workoutClock = resumeWorkoutClock(state.workoutClock, performance.now());
      saveState();
      reflectWorkoutClock();
    } else {
      checkpointActiveWorkout({ pause: true });
    }
    return;
  }
  if (action === "edit-workout-duration") return openDurationEditor(target.dataset.index);
  if (action === "review-workout-duration") return reviewDurationCorrection();
  if (action === "confirm-workout-duration") return applyDurationCorrection();
  if (action === "request-finish-workout") return requestFinishWorkout();
  if (action === "confirm-finish-workout") return openReadinessCheck();
  if (action === "prev-exercise") { collectCurrentExercise(); state.holdTimer=null; clearRestTimer({ persist: false }); state.workoutIndex = Math.max(0, state.workoutIndex - 1); saveState(); renderWorkout(); return; }
  if (action === "next-exercise") { collectCurrentExercise(); state.holdTimer=null; clearRestTimer({ persist: false }); if (state.workoutIndex < state.activeWorkout.exercises.length - 1) { state.workoutIndex += 1; saveState(); renderWorkout(); } else { saveState(); openReadinessCheck(); } return; }
  if (action === "submit-readiness") { const readiness = { sleep: Number($("#sleepScore")?.value || 7), energy: Number($("#energyScore")?.value || 7), mood: Number($("#moodScore")?.value || 8) }; const note = $("#workoutNote")?.value.trim() || ""; target.disabled = true; target.textContent = "Анализирую…"; await finishWorkout(readiness, note); return; }
  if (action === "analysis-done") { modalRoot.innerHTML = ""; setScreen("progress"); return; }
  if (action === "reset-app") return profileSheet("Сбросить данные?", '<p>Локальный профиль, план и журнал будут удалены.</p><button class="secondary-button" data-action="confirm-reset">Удалить локальные данные</button>');
  if (action === "confirm-reset") { state.resetting = true; clearTimeout(saveStateTimer); localStorage.removeItem("forma-ai-state"); window.location.replace("/?reset"); return; }
  if (action === "install") {
    if (state.deferredInstall) { state.deferredInstall.prompt(); await state.deferredInstall.userChoice; state.deferredInstall = null; }
    else toast("На iPhone: Поделиться → На экран «Домой»");
  }

  if (target.classList.contains("prompt-chip")) sendCoachMessage(target.textContent);
});

document.addEventListener("input", (event) => {
  if (event.target.id === "exerciseCardSearch") {
    state.exerciseCardFilters.query=event.target.value;
    $("#exerciseCardResults").innerHTML=exerciseResults(state.exerciseCards,state.exerciseCardFilters);
    return;
  }
  if (event.target.id === "catalogQuery") {
    state.filters.query = event.target.value;
    $("#catalogResults").innerHTML = catalogResults(state, exerciseMap());
    return;
  }
  if (state.screen !== "workout" || !state.activeWorkout) return;
  const exercise = state.activeWorkout.exercises[state.workoutIndex];
  if (event.target.dataset?.setWeight !== undefined) {
    const raw = event.target.value.trim();
    exercise.setLogs[Number(event.target.dataset.setWeight)].weight = raw === "" ? "" : (Number(raw) || 0);
    scheduleSaveState();
  }
  if (event.target.dataset?.setReps !== undefined) {
    exercise.setLogs[Number(event.target.dataset.setReps)].reps = Number(event.target.value) || 0;
    scheduleSaveState();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.dataset.exerciseFacet) {
    state.exerciseCardFilters[event.target.dataset.exerciseFacet]=event.target.value;
    $("#exerciseCardResults").innerHTML=exerciseResults(state.exerciseCards,state.exerciseCardFilters);
    return;
  }
  if (event.target.id === "formaTheme") { state.theme = event.target.value; applyTheme(); saveState(); return; }
  if (state.screen !== "workout" || !state.activeWorkout) return;
  const exercise = state.activeWorkout.exercises[state.workoutIndex];
  if (event.target.id === "rpe") {
    exercise.rpeRecorded = event.target.value !== "";
    exercise.rpe = exercise.rpeRecorded ? Number(event.target.value) : null;
    saveState();
  }
  if (event.target.id === "pain") {
    exercise.pain = Number(event.target.value) || 0;
    saveState();
    updatePainGuidance();
  }
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "profileEditForm") {
    event.preventDefault();
    const form=new FormData(event.target);
    try {
      state.profile=checkedProfileEdit(state.profile,{...Object.fromEntries(form),trainingDays:form.getAll("trainingDays"),equipment:form.getAll("equipment")});
      $("#avatarText").textContent=state.profile.name.charAt(0).toUpperCase();
      modalRoot.innerHTML="";saveState();render();toast("Профиль сохранён. План и журнал не изменились.");
    } catch(error){ toast(error.message); }
    return;
  }
  if (event.target.id === "catalogSearch") { event.preventDefault(); return; }
  if (event.target.id !== "coachForm") return;
  event.preventDefault();
  const input = $("#coachInput");
  const text = input.value;
  input.value = "";
  sendCoachMessage(text);
});

function suspendWorkoutForPage() {
  if (state.resetting || state.auditRunning) return;
  if (state.screen === "workout" && state.activeWorkout) collectCurrentExercise();
  state.workoutClock = pauseWorkoutClock(state.workoutClock, performance.now());
  saveState();
}

window.addEventListener("pagehide", suspendWorkoutForPage);
document.addEventListener("freeze", suspendWorkoutForPage);
function reflectWorkoutAfterPageReturn() {
  reflectWorkoutClock();
  activeWorkoutStatus();
}
window.addEventListener("pageshow", reflectWorkoutAfterPageReturn);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") suspendWorkoutForPage();
  else reflectWorkoutAfterPageReturn();
});
setInterval(() => checkpointActiveWorkout({ visibleOnly: true }), WORKOUT_CHECKPOINT_MS);

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  state.deferredInstall = event;
});


async function ensureCurrentPlanSchema() {
  if (!state.profile) return;
  const valid = state.plan?.id && state.plan?.cycleWeeks === 8 && Array.isArray(state.plan.workouts) && Array.isArray(state.plan.weeks) && state.plan.weeks.length === 8;
  if (valid) return;
  const previous = state.plan;
  const plan = generatePlan(state.profile,{cycleNumber:previous?.cycleNumber||1});
  if (previous) copySuggestedWeights(previous, plan);
  state.plan = plan;
  if (!state.activeWorkout?.catalogId) { state.activeWorkout = null; state.workoutClock = null; state.restTimer = null; }
  saveState();
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const light = state.theme === "light" || (state.theme === "system" && matchMedia("(prefers-color-scheme: light)").matches);
  $('meta[name="theme-color"]').content = light ? "#F6F0FB" : "#0B0916";
}
matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme);

function dumbbellFields(p,onboard=false) {
  const mode=p.dumbbellMode||"unspecified";
  return '<label class="field">Тип гантелей<select '+(onboard?'id="onboardDumbbellMode"':'name="dumbbellMode"')+'>'+
    Object.entries(dumbbellModes).map(([id,label])=>'<option value="'+id+'" '+(id===mode?'selected':'')+'>'+label+'</option>').join("")+
    '</select></label><label class="field">Вес одной гантели / максимум, кг<input '+(onboard?'id="onboardDumbbellKg"':'name="maxDumbbellKg"')+
    ' inputmode="decimal" value="'+escapeHtml(p.maxDumbbellKg??"")+'" placeholder="Например, 5"></label>';
}

function openProfileEditor() {
  const p=state.profile;
  if (!p) return;
  pendingAdaptation=null;
  const options=(name,label,choices)=>'<label class="field">'+label+'<select name="'+name+'">'+Object.entries(choices).map(([key,value])=>'<option value="'+key+'" '+(String(p[name])===key?'selected':'')+'>'+value+'</option>').join('')+'</select></label>';
  const fields=[["name","Имя","text"],["age","Возраст","numeric"],["height","Рост, см","decimal"],["weight","Вес, кг","decimal"]].map(([key,name,mode])=>'<label class="field">'+name+'<input name="'+key+'" inputmode="'+mode+'" required value="'+escapeHtml(p[key])+'"></label>').join("");
  const days=(p.trainingDays||[]).map(Number);
  profileSheet("Редактировать профиль",'<p class="subtle">План, подходы и история не сбрасываются. Новые настройки применятся к будущим расчётам.</p><form id="profileEditForm"><div class="form-grid">'+fields+
    options("sex","Пол",sexNames)+options("goal","Цель",{strength:"Сила",muscle:"Мышцы",fat_loss:"Снижение веса",endurance:"Выносливость",functional:"Функциональная форма",posture:"Осанка",return:"Возвращение",wellness:"Самочувствие"})+
    options("level","Уровень",{beginner:"Начинающий",intermediate:"Средний",advanced:"Продвинутый"})+options("focus","Акцент",{balanced:"Баланс",glutes:"Ягодицы / ноги",upper:"Верх тела",posture:"Спина / осанка"})+
    options("trainingLocation","Где", {home:"Дома",gym:"В зале",mixed:"Дом и зал"})+options("daysPerWeek","Тренировок в неделю",{2:2,3:3,4:4,5:5})+options("duration","Минут",{30:30,45:45,60:60})+'</div>'+
    '<fieldset><legend>Дни недели</legend><div class="v2-check-grid">'+["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map((name,i)=>'<label><input type="checkbox" name="trainingDays" value="'+i+'" '+(days.includes(i)?'checked':'')+'> '+name+'</label>').join("")+'</div></fieldset>'+
    '<fieldset><legend>Оборудование</legend><div class="v2-check-grid">'+Object.entries(equipmentNames).map(([id,name])=>'<label><input type="checkbox" name="equipment" value="'+id+'" '+((p.equipment||[]).includes(id)||id==="bodyweight"?'checked':'')+' '+(id==="bodyweight"?'disabled':'')+'> '+name+'</label>').join("")+
    '</div><div class="form-grid">'+dumbbellFields(p)+'</div></fieldset><button type="submit" class="primary-button wide">Сохранить профиль</button><button type="button" class="secondary-button wide" data-close-modal>Отмена</button></form>');
}

let pendingDurationEdit = null;

function openDurationEditor(rawIndex) {
  if (state.screen !== "progress" || !/^\d+$/.test(rawIndex ?? "")) return;
  const index = Number(rawIndex);
  const log = state.logs[index];
  const info = historicDuration(log);
  if (!log || !["partial","legacy"].includes(info.source)) return;
  pendingDurationEdit = { index, log, seconds: null };
  profileSheet("Уточнить длительность", '<p>Укажи только время активной тренировки, включая обычный отдых. Не включай паузы и время, когда приложение было закрыто.</p>'
    + '<label class="field">Длительность, ЧЧ:ММ:СС<input id="workoutDurationInput" type="text" placeholder="00:30:00" maxlength="16" autocomplete="off"></label>'
    + '<p id="workoutDurationError" class="subtle" role="alert" hidden>Введи длительность в формате ЧЧ:ММ:СС, например 00:30:00.</p>'
    + '<button class="primary-button wide" data-action="review-workout-duration">Проверить</button>');
}

function reviewDurationCorrection() {
  const edit = pendingDurationEdit;
  if (!edit || state.logs[edit.index] !== edit.log) return;
  const field = $("#workoutDurationInput");
  if (!field) return;
  const seconds = parseWorkoutDuration(field.value);
  if (seconds === null) {
    $("#workoutDurationError").hidden = false;
    field.setAttribute("aria-invalid", "true");
    field.focus();
    return;
  }
  edit.seconds = seconds;
  profileSheet("Сохранить время?", '<p>Установить длительность <b>'+formatWorkoutDuration(seconds)+'</b>? Исходное значение сохранится, подходы не изменятся.</p>'
    + '<button class="secondary-button wide" data-close-modal>Отмена</button>'
    + '<button class="primary-button wide" data-action="confirm-workout-duration">Подтвердить</button>');
}

function applyDurationCorrection() {
  const edit = pendingDurationEdit;
  if (!edit || state.screen !== "progress" || state.logs[edit.index] !== edit.log) return;
  const corrected = manuallyCorrectDuration(edit.log, edit.seconds);
  if (!corrected) return;
  Object.assign(edit.log, corrected);
  pendingDurationEdit = null;
  closeAppModal();
  saveState();
  render();
  toast("Длительность обновлена");
}

function profileSheet(title, content) {
  modalRoot.innerHTML = '<div class="modal-backdrop" data-close-modal><section class="bottom-sheet" role="dialog" aria-modal="true" aria-labelledby="profileDialogTitle"><div class="sheet-handle"></div><div class="sheet-head"><h2 id="profileDialogTitle">'+escapeHtml(title)+'</h2><button class="close-button" data-close-modal aria-label="Закрыть">×</button></div>'+content+'</section></div>';
  $(".close-button", modalRoot)?.focus();
}

const offlineMegabytes=bytes=>Number.isFinite(bytes)?(bytes/1048576).toLocaleString("ru-RU",{maximumFractionDigits:1})+" МиБ":null;
function offlinePackMessage(data) {
  if(!Number.isInteger(data?.total)||data.total<1)return "Размер пакета пока не определён.";
  const size=offlineMegabytes(data.totalBytes);
  const local=offlineMegabytes(data.cachedBytes);
  return `Изображения в кеше: ${data.count} из ${data.total}${size?` · ${local||"—"} из ${size}`:""}.`;
}

function profileSettings() {
  const names = {dark:"Тёмная",light:"Светлая",system:"Системная"};
  profileSheet("Настройки", '<label class="field">Тема<select id="formaTheme">'+Object.entries(names).map(([id,label])=>'<option value="'+id+'" '+(state.theme===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'
    +'<button class="secondary-button wide" data-action="install">Установить приложение</button>'
    +'<button class="secondary-button wide" data-action="cache-catalog" '+(!state.online?'disabled':'')+'>Скачать пакет изображений для офлайна</button><p class="subtle" id="cacheStatus" role="status">Проверяю размер пакета и локальный кеш…</p>');
  const status=$("#cacheStatus");
  const worker=navigator.serviceWorker?.controller;
  if(!worker){status.textContent="Кеш ещё готовится. Открой настройки снова после первой загрузки.";return;}
  const req=new MessageChannel();
  const timer=setTimeout(()=>{req.port1.close();if(status.isConnected)status.textContent="Не удалось определить размер пакета.";},8000);
  req.port1.onmessage=({data})=>{clearTimeout(timer);req.port1.close();if(status.isConnected)status.textContent=data.error?data.error:offlinePackMessage(data);};
  worker.postMessage({type:"OFFLINE_PACK_STATUS"},[req.port2]);
}

async function cacheCatalog(button) {
  const status = $("#cacheStatus");
  if (!status) return;
  if (!navigator.serviceWorker?.controller) { status.textContent = "Сначала открой приложение с интернетом, чтобы подготовить кеш."; return; }
  button.disabled = true;
  status.textContent = "Кеш подготавливается…";
  const port = new MessageChannel();
  let timer;
  const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>stop("Загрузка остановилась. Повтори её: сохранённые файлы не скачаются снова."),120000);};
  function stop(message) { clearTimeout(timer);port.port1.close();if(status.isConnected)status.textContent=message;if(button.isConnected)button.disabled=!state.online; }
  port.port1.onmessage = ({data}) => {
    if (data.error) return stop("Не удалось: "+data.error);
    if (data.done) return stop("Офлайн-пакет готов. "+offlinePackMessage(data));
    arm();
    if(status.isConnected)status.textContent=offlinePackMessage(data);
  };
  arm();
  navigator.serviceWorker.controller.postMessage({type:"WARM_CATALOG"}, [port.port2]);
}

window.addEventListener("offline", () => { state.online = false; $("#networkStatus").innerHTML = banner(); });
window.addEventListener("online", () => {
  state.online = true; $("#networkStatus").innerHTML = banner();
  void synchronizePending();
});

function closeAppModal(){
  pendingDurationEdit = null;
  const focus=modalRoot.restoreFocus;
  modalRoot.innerHTML="";
  delete modalRoot.dataset.exerciseDialog;
  modalRoot.restoreFocus=null;
  if(focus?.isConnected)focus.focus();
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && modalRoot.querySelector(".modal-backdrop")) closeAppModal();
  if (event.key !== "Tab" || !modalRoot.dataset.exerciseDialog) return;
  const buttons=$$("button:not([disabled])",modalRoot);
  if(!buttons.length)return;
  const first=buttons[0],last=buttons.at(-1);
  if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
});

function reportPhotoWorker(){
  const active=navigator.serviceWorker.controller;
  if(!active || !("caches" in window))return;
  const channel=new MessageChannel();
  const timer=setTimeout(()=>channel.port1.close(),3000);
  channel.port1.onmessage=({data})=>{
    clearTimeout(timer);channel.port1.close();
    if(data.cache!=="forma-ai-v2-liquid-glass-10-catalog-2-dev-2")return;
    document.documentElement.dataset.formaPhotoWorker=data.cache;
  };
  active.postMessage({type:"FORMA_PHOTO_STATUS"},[channel.port2]);
}

async function boot() {
  loadState();
  applyTheme();
  const staticJson = path => fetch(path).then(r => { if (!r.ok) throw Error(path); return r.json(); });
  const [catalog, library, config, cards, expansion] = await Promise.allSettled([
    staticJson("/data/catalog-v2.json"), staticJson("/data/exercises-v2.json?v=glass-5"), state.online ? api("/api/config") : Promise.resolve(state.config), staticJson("/data/exercise-cards.json?v=glass-5"), staticJson("/data/catalog-expansion-v1.json")
  ]);
  if (cards.status === "fulfilled") state.exerciseCards = cards.value.cards;
  if (catalog.status === "fulfilled") {
    const legacy=catalog.value.cards;
    const extra=expansion.status==="fulfilled" && expansion.value.schemaVersion===1 && Array.isArray(expansion.value.cards) ? expansion.value.cards : [];
    const ids=new Set(legacy.map(w=>w.id));
    state.catalog=[...legacy,...extra.filter(w=>!ids.has(w.id))];
  }
  if (library.status === "fulfilled") state.exercises = removeRetiredVisuals(library.value.exercises);
  else if (state.online) state.exercises = (await api("/api/exercises").catch(()=>({}))).exercises || [];
  if (config.status === "fulfilled") state.config = config.value;
  else if (config.reason?.offline) state.online = false;
  setExerciseCatalog(state.exercises);
  if (state.exercises.length) refreshSessionLoadFields(state.activeWorkout);
  if (!state.plan && !state.pending.length && state.exercises.length) await ensureCurrentPlanSchema().catch(console.warn);
  if (state.profile) saveState();
  if (state.profile) $("#avatarText").textContent = (state.profile.name || "И").trim().charAt(0).toUpperCase();
  render();
  if ("serviceWorker" in navigator) {
    let controller = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange",() => {
      const next=navigator.serviceWorker.controller;
      if(controller && next && controller!==next) { suspendWorkoutForPage(); location.reload(); }
      controller=next;
    });
    navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).then(reportPhotoWorker).catch(console.warn);
  }
  void synchronizePending();
}

boot();
