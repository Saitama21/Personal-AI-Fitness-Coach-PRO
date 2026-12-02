import { emergencyCoachReply } from "./coach-safety.js?v=glass-4";

const scripts = {
  ru: {
    noPlan: "Плана пока нет. Сначала настрой профиль и создай план; я смогу подсказать, что в ближайшей тренировке.",
    plan: (week, title, moves, place) => `Неделя ${week}. ${place}${title ? `Ближайшая тренировка: «${title}»${moves ? `. Первые упражнения: ${moves}` : ""}.` : "На этой неделе больше нет незавершённых тренировок."}`,
    home: "Тренируешься дома. ", gym: "Тренируешься в зале. ",
    noLog: "В журнале пока нет записей. Отметь выполненные подходы и сохрани тренировку, чтобы я мог разобрать результат.",
    log: (title, done, total) => `Последняя запись: «${title || "Тренировка"}». Готовых подходов: ${done} из ${total}.`,
    metrics: (completion, rpe) => ` Анализ этой записи: ${completion}% выполнения${rpe == null ? "" : `, средний RPE ${rpe}`}.`,
    pending: " Анализ этой записи ещё не готов.",
    progress: "Повышай нагрузку только когда все рабочие подходы дошли до верхней границы повторений при стабильной технике и RPE не выше 8. Иначе оставь вес и добавляй повторы постепенно.",
    recommendation: (name, note) => `По последнему анализу, «${name}»: ${note}`,
    inventory: list => `В профиле указано: ${list}.`,
    limited: n => ` Лимит на одну гантель: ${n} кг.`,
    noInventory: "В профиле оборудование пока не указано.",
    replace: "Для замены укажи упражнение и какое оборудование сейчас под рукой. Подбираем замену по движению, а не только по группе мышц. План автоматически не меняю.",
    rest: "Если сегодня мало сил, не повышай нагрузку. При обычной усталости можно оставить больше повторений в запасе, сократить тренировку или перенести её. При плохом самочувствии остановись.",
    symptom: "Не делай движение через боль, онемение или головокружение. Прекрати нагрузку. Если симптом сильный, не проходит или усиливается, обратись за медицинской помощью. Не могу определить причину по чату.",
    help: "Я локальный тренер без интернета: могу показать следующий день плана, оборудование из профиля и последний результат, подсказать по рабочему весу или замене. Например, спроси «Что сегодня по плану?» или «Как прошла последняя тренировка?»."
  },
  uk: {
    noPlan: "Плану ще немає. Налаштуй профіль і створи план, тоді я підкажу, що в найближчому тренуванні.",
    plan: (week, title, moves, place) => `Тиждень ${week}. ${place}${title ? `Найближче тренування: «${title}»${moves ? `. Перші вправи: ${moves}` : ""}.` : "На цьому тижні більше немає незавершених тренувань."}`,
    home: "Тренуєшся вдома. ", gym: "Тренуєшся в залі. ",
    noLog: "У журналі ще немає записів. Познач виконані підходи й збережи тренування.",
    log: (title, done, total) => `Останній запис: «${title || "Тренування"}». Виконано ${done} із ${total} підходів.`,
    metrics: (completion, rpe) => ` Аналіз цього запису: ${completion}% виконання${rpe == null ? "" : `, середній RPE ${rpe}`}.`,
    pending: " Аналіз цього запису ще не готовий.",
    progress: "Збільшуй навантаження лише коли у всіх робочих підходах досягнуто верхньої межі повторень зі стабільною технікою та RPE не вище 8. Інакше збережи вагу й поступово додавай повторення.",
    recommendation: (name, note) => `За останнім аналізом, «${name}»: ${note}`,
    inventory: list => `У профілі вказано: ${list}.`,
    limited: n => ` Межа на одну гантель: ${n} кг.`,
    noInventory: "У профілі ще не вказано обладнання.",
    replace: "Для заміни вкажи вправу й доступне обладнання. Підбираємо заміну за рухом, а не лише за групою м’язів. План автоматично не змінюю.",
    rest: "Якщо сьогодні мало сил, не збільшуй навантаження. За звичайної втоми залиш більше повторень у запасі, скороти тренування або перенеси його. За поганого самопочуття зупинись.",
    symptom: "Не тренуйся через біль, оніміння або запаморочення. Припини навантаження. Якщо симптом сильний, не минає або посилюється, звернись по медичну допомогу. Я не можу визначити причину в чаті.",
    help: "Я локальний тренер, працюю без інтернету. Можу показати найближче тренування, обладнання з профілю й останній результат або підказати щодо робочої ваги чи заміни вправи."
  },
  en: {
    noPlan: "There is no plan yet. Set up your profile and create a plan so I can show your next workout.",
    plan: (week, title, moves, place) => `Week ${week}. ${place}${title ? `Next workout: “${title}”${moves ? `. First exercises: ${moves}` : ""}.` : "There are no unfinished workouts left this week."}`,
    home: "You train at home. ", gym: "You train at the gym. ",
    noLog: "Your log is empty. Record your sets and save a workout so I can review the result.",
    log: (title, done, total) => `Latest entry: “${title || "Workout"}”. ${done} of ${total} sets completed.`,
    metrics: (completion, rpe) => ` Analysis of this entry: ${completion}% completion${rpe == null ? "" : `, average RPE ${rpe}`}.`,
    pending: " Analysis for this entry is pending.",
    progress: "Increase the load only after reaching the top of your rep range in every working set with consistent technique and an RPE of 8 or less. Otherwise keep the load and build reps first.",
    recommendation: (name, note) => `From your latest analysis, “${name}”: ${note}`,
    inventory: list => `Your profile lists: ${list}.`,
    limited: n => ` Maximum per dumbbell: ${n} kg.`,
    noInventory: "Your profile does not list any equipment yet.",
    replace: "Tell me the exercise and equipment you can use. Match the movement pattern, not just the muscle group. I will not change your plan automatically.",
    rest: "If you are low on energy, do not increase the load. For ordinary fatigue, leave more reps in reserve, shorten the workout, or reschedule. If you feel unwell, stop.",
    symptom: "Do not push through pain, numbness, or dizziness. Stop exercising. If the symptom is severe, persists, or worsens, seek medical help. I cannot determine the cause in chat.",
    help: "I am an offline coach. Ask about your next workout, saved equipment, latest results, working weights, or exercise substitutions."
  }
};

const equipment = {
  bodyweight:["собственный вес","власна вага","body weight"], dumbbells:["гантели","гантелі","dumbbells"],
  barbell:["штанга","штанга","barbell"], cable:["блочный тренажёр","блоковий тренажер","cable machine"],
  machine:["тренажёры","тренажери","machines"], bench:["скамья","лава","bench"], rack:["стойка","стійка","rack"], pullup_bar:["турник","турнік","pull-up bar"],
  kettlebell:["гиря","гиря","kettlebell"],double_kettlebell:["две гири","дві гирі","two kettlebells"],
  band:["длинная резинка","довга стрічка","long resistance band"],
  band_anchor:["крепление ленты на уровне корпуса","кріплення стрічки на рівні тулуба","mid-height band anchor"],
  band_high_anchor:["верхнее крепление ленты","верхнє кріплення стрічки","overhead band anchor"],
  mini_band:["мини-лента","міністрічка","mini band"],parallel_bars:["брусья","бруси","parallel bars"],
  suspension_trainer:["подвесные петли","підвісні петлі","suspension trainer"],
  slam_ball:["слэмбол","слембол","slam ball"],step:["степ-платформа","степ-платформа","step"],
  fixed_bar:["закреплённая низкая перекладина","закріплена низька перекладина","fixed low bar"],
  stable_support:["устойчивая опора","стійка опора","stable support"],chair:["устойчивый стул","стійкий стілець","sturdy chair"],
  wall:["свободная стена","вільна стіна","wall"],mat:["коврик","килимок","mat"],
  leg_extension_machine:["тренажёр разгибания ног","тренажер розгинання ніг","leg extension machine"],
  seated_calf_machine:["тренажёр икр сидя","тренажер для литок сидячи","seated calf machine"],
  hip_adductor_machine:["тренажёр сведения бёдер","тренажер зведення стегон","hip adductor machine"]
};

export function localCoachReply(message, context = {}) {
  const urgent = emergencyCoachReply(message);
  if (urgent) return urgent;
  const text = String(message ?? "").normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[’‘']/g,"'");
  const lang = /[а-яіїєґ]/u.test(text) ? (/\b(?:uk|uk-UA)\b/i.test(context.locale ?? "") || /[іїєґ]|(?:^|\s)(?:що|як|вага|болить|після|вдома)(?=$|\W)/u.test(text) ? "uk" : "ru") : "en";
  const t = scripts[lang];
  const { profile, plan, latestLog, latestAnalysis, activeWorkout } = context;
  const reply = text => ({provider:"local",text});
  const match = re => re.test(text);
  const logMatchesAnalysis = latestLog && latestAnalysis && latestLog.id === latestAnalysis.workoutId;
  if (match(/(?<!\p{L})(?:болит|болят|болить|болять|(?:острая|резкая|сильная) боль|(?:гострий|сильний) біль|прострел[а-я]*|онемени[ея]|оніміло|оніміння|головокружени[ея]|кружится голова|запаморочення|паморочиться голова|dizzi(?:ness|er)|dizzy|numbness|hurts?|sharp pain|severe pain)(?!\p{L})/u)) return reply(t.symptom);
  if (match(/мало (?:энергии|сил)|без сил|устал[аи]?|втом[а-яіїє]*|мало енергії|low energy|tired|fatigued/u)) return reply(t.rest);
  if (match(/замен|замін|занят тренаж|тренажер зайнят|нет оборудования|немає обладнання|(?:substitut|replac|alternative)/u)) return reply(t.replace);
  if (match(/увелич[а-я]* вес|повыс[а-я]* вес|рабоч[а-я]* вес|добав[а-я]* вес|збільш[а-яіїє]* ваг|робоч[а-яіїє]* ваг|increase (?:the |my )?(?:weight|load)|working weight/u)) {
    const recs = logMatchesAnalysis && Array.isArray(latestAnalysis.recommendations) && lang === "ru" ? latestAnalysis.recommendations : [];
    const rec = recs.find(r => typeof r.name === "string" && r.name.toLowerCase().replace(/ё/g,"е").length >= 3 && text.includes(r.name.toLowerCase().replace(/ё/g,"е")));
    return reply(rec?.note ? t.recommendation(rec.name, rec.note) + " " + t.progress : t.progress);
  }
  if (match(/журнал|результат|прошл[а-я]* тренировк|последн[а-я]* тренировк|останні[а-яіїє]* тренуван|як пройшл|progress|results?|latest (?:session|workout)|workout log|прогресс|прогрес/u)) {
    if (!latestLog) return reply(t.noLog);
    const sets = (latestLog.entries ?? []).flatMap(e => Array.isArray(e.sets) ? e.sets : []);
    const metrics = latestLog.metrics ?? (logMatchesAnalysis ? latestAnalysis.metrics : null);
    return reply(t.log(latestLog.title, sets.filter(s => s.done === true).length, sets.length)
      + (latestLog.pending ? t.pending : Number.isFinite(metrics?.completion) ? t.metrics(metrics.completion, metrics.avgRpe) : ""));
  }
  if (match(/оборудован|инвентар|обладнан|споряджен|equipment|inventory/u)) {
    const i = ["ru","uk","en"].indexOf(lang);
    const labels = (profile?.equipment ?? []).map(k => equipment[k]?.[i]).filter(Boolean);
    return reply(labels.length ? t.inventory([...new Set(labels)].join(", ")) + (Number.isFinite(profile.maxDumbbellKg) && profile.maxDumbbellKg > 0 && profile.equipment.includes("dumbbells") ? t.limited(profile.maxDumbbellKg) : "") : t.noInventory);
  }
  if (match(/план|следующ[а-я]* тренировк|наступн[а-яіїє]* тренуван|что сегодня|що сьогодні|next workout|today.?s workout|training plan|my plan/u)) {
    if (!plan) return reply(t.noPlan);
    const next = activeWorkout || plan.workouts?.find(w=>w.status!=="done");
    const moves = next?.exercises?.slice(0,3).map(e=>e.name).filter(Boolean).join(", ");
    const place = profile?.trainingLocation === "home" ? t.home : profile?.trainingLocation === "gym" ? t.gym : "";
    return reply(t.plan(plan.week ?? 1, next?.title, moves, place));
  }
  return reply(t.help);
}
