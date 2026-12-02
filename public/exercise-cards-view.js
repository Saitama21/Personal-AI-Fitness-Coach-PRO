import { prescriptionLabel } from "./prescription-label.js";
import { exerciseMuscles, equipmentFacets, exerciseEquipment, exerciseLevels, coaches, phases, findExerciseCards } from "./exercise-cards.js?v=catalog-preview-2-dev-1";
import { icon } from "./forma-v2.js?v=catalog-preview-2-dev-1";
const esc = value=>String(value ?? "").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
function filterSelect(key,label,options,selected){
 return `<label class="field">${label}<select data-exercise-facet="${key}"><option value="">Все</option>${Object.entries(options).map(([id,text])=>`<option value="${id}" ${id===selected?"selected":""}>${text}</option>`).join("")}</select></label>`;
}
export function exerciseLibraryView(cards, filters) {
 return `<section class="v2-page"><header class="v2-head"><button class="v2-ico" data-action="go-catalog" aria-label="К тренировкам">${icon("arrow")}</button><h1>Упражнения</h1></header>
 <p class="subtle">Техника и ошибки отдельно от программы. Подходы, повторы и отдых задаёт тренировка.</p>
 <label class="field">Поиск<input type="search" id="exerciseCardSearch" placeholder="Например, планка" value="${esc(filters.query)}"></label>
 <div class="form-grid">
 ${filterSelect("muscle","Группа мышц",exerciseMuscles,filters.muscle)}
 ${filterSelect("equipment","Инвентарь",equipmentFacets,filters.equipment)}
 ${filterSelect("difficulty","Сложность",exerciseLevels,filters.difficulty)}
 ${filterSelect("trainer","Тренер на фото",coaches,filters.trainer)}
 </div><button type="button" class="secondary-button" data-action="exercise-filters-reset">Сбросить поиск и фильтры</button>
 <div id="exerciseCardResults">${exerciseResults(cards,filters)}</div></section>`;
}
export function exerciseResults(cards,filters) {
 const found=findExerciseCards(cards,filters);
 return `<p class="v2-results-note" role="status">${found.length} из ${cards.length} упражнений</p><div class="v2-results">${found.map(c=>`<button class="v2-menu-row" data-exercise="${c.id}"><span><b>${esc(c.name)}</b><small>${exerciseMuscles[c.primaryMuscle.group]} · ${exerciseLevels[c.difficulty]}${c.trainerId?' · '+coaches[c.trainerId]:' · Обложка на проверке'}</small></span>${icon("next")}</button>`).join("")||'<p>Упражнения не найдены. Измени поиск или фильтры.</p>'}</div>`;
}
const gear = options=>options.map(group=>group.map(e=>exerciseEquipment[e]).join(" + ")).join(" или ");
export function exerciseCardView(card, workoutContext, count, legacy, sessionPrescription) {
 const a=card.illustration;
 const patterns={horizontal_pull:"Горизонтальная тяга",vertical_pull:"Вертикальная тяга",horizontal_push:"Горизонтальный жим",vertical_push:"Вертикальный жим",squat:"Приседание",hip_hinge:"Тазобедренное сгибание",unilateral_knee_dominant:"Односторонняя опора",carry:"Перенос нагрузки",hip_abduction:"Отведение бедра",knee_extension:"Разгибание колена",plantar_flexion:"Подъём на носки",hip_adduction:"Сведение бёдер",arm_support_hold:"Удержание упора"};
 const categories={functional:"Функциональное движение",mobility:"Мобильность",stretching:"Растяжка",balance:"Баланс",cardio:"Кардио",yoga:"Йога",pilates:"Пилатес",warmup_cooldown:"Разминка / заминка",free_weights:"Свободные веса",bodyweight:"Собственный вес",machines:"Тренажёр"};
 const formatRange=(range,unit)=>range?esc((range[0]===range[1]?range[0]:range.join("–"))+" "+unit):"";
 const alternates=card.alternativeLabels||[];
 const generic=card.prescription?.workSeconds
   ? {unit:"сек.",repRange:{min:card.prescription.workSeconds[0],max:card.prescription.workSeconds[1]}}
   : card.prescription?.repetitions
     ? {repRange:{min:card.prescription.repetitions[0],max:card.prescription.repetitions[1]}}
     : null;
 const supply=sessionPrescription || generic ? prescriptionLabel(sessionPrescription || generic) : "";
 const linked=!workoutContext&&count>0?`<button class="primary-button wide" data-action="workouts-by-exercise" data-id="${card.id}">Тренировки с этим упражнением · ${count}</button>`:"";
 return `<div class="modal-backdrop" data-close-modal><section class="bottom-sheet technique-sheet exercise-data-card" role="dialog" aria-modal="true" aria-labelledby="exerciseCardTitle">
 <div class="sheet-handle"></div><div class="sheet-head"><div><p class="eyebrow">Техника упражнения</p><h2 id="exerciseCardTitle">${esc(card.name)}</h2></div><button class="close-button" data-close-modal aria-label="Закрыть">×</button></div>
 ${a?`<figure><img class="v2-photo" data-art-contract="exercise-3x2" src="${esc(a.src)}" alt="${esc(a.alt)}" width="1200" height="800"><figcaption>${coaches[card.trainerId]}${phases[a.phase]?" · "+phases[a.phase]:""}</figcaption></figure>`:`<p class="v2-network">Обложка на проверке. ${esc(card.review)}</p>`}
 ${card.additionalPhotos?.length?`<details><summary>Дополнительные фазы · ${card.additionalPhotos.length}</summary>
 ${card.additionalPhotos.map(img=>`<figure><img class="v2-photo" data-art-contract="exercise-3x2" loading="lazy" src="${esc(img.src)}" alt="${esc(img.alt)}" width="${img.width}" height="${img.height}"><figcaption>${esc(phases[img.phase]||img.alt)}</figcaption></figure>`).join("")}</details>`:""}
 <p>${esc(card.description)}</p>
 <dl class="exercise-data-facts"><div><dt>Уровень</dt><dd>${exerciseLevels[card.difficulty]}</dd></div><div><dt>Инвентарь</dt><dd>${esc(gear(card.equipmentOptions))}</dd></div>
 <div><dt>Основные мышцы</dt><dd>${esc((card.primaryMuscles||[card.primaryMuscle]).map(m=>m.name).join(", "))}</dd></div><div><dt>Дополнительные</dt><dd>${esc((card.supportingMuscles||card.secondaryMuscles).map(m=>m.name).join(", "))}</dd></div>
 ${patterns[card.movementPattern]||categories[card.category]?`<div><dt>Характер движения</dt><dd>${esc(patterns[card.movementPattern]||categories[card.category])}</dd></div>`:""}</dl>
 <h3>Техника</h3><ol class="exercise-data-steps">${card.technique.map(step=>`<li>${esc(step)}</li>`).join("")}</ol>
 <h3>Ошибки и исправления</h3><ul class="exercise-data-steps">${card.mistakes.map(({mistake,fix})=>`<li><b>${esc(mistake)}.</b> ${esc(fix)}</li>`).join("")}</ul>
 ${card.breathing?`<p><b>Дыхание:</b> ${esc(card.breathing)}</p>`:""}
 ${sessionPrescription ? `<p><b>По программе:</b> ${esc(sessionPrescription.sets)} × ${esc(supply)} · отдых ${esc(sessionPrescription.rest)} сек.</p>`
 : card.prescription ? `<p><b>Ориентир:</b> ${formatRange(card.prescription.sets,"подх.")}${supply?" · "+esc(supply):""} · отдых ${formatRange(card.prescription.restSeconds,"сек.")}. Рабочую нагрузку задаёт тренировка.</p>` : ""}
 ${card.precautions?.length?`<p class="safety-note">${esc(card.precautions.join(" "))}</p>`:""}
 ${card.regressions?.length?`<p><b>Как упростить:</b> ${esc(card.regressions.join(" "))}</p>`:""}
 ${card.progressions?.length?`<p><b>Как усложнить:</b> ${esc(card.progressions.join(" "))}</p>`:""}
 ${alternates.length?`<p><b>Другие варианты:</b> ${esc(alternates.join(", "))}.</p>`:""}
 ${!card.precautions?.length&&legacy?.contraindication?`<p class="safety-note">${esc(legacy.contraindication)}${legacy.alternative?` <b>Вариант:</b> ${esc(legacy.alternative)}.`:""}</p>`:""}
 ${linked}</section></div>`;
}
