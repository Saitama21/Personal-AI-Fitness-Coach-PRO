import { exerciseMuscles, equipmentFacets, exerciseEquipment, exerciseLevels, coaches, phases, findExerciseCards } from "./exercise-cards.js?v=photos-3";
import { icon } from "./forma-v2.js?v=photos-3";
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
export function exerciseCardView(card, workoutContext, count, legacy) {
 const a=card.illustration;
 const linked=!workoutContext&&count>0?`<button class="primary-button wide" data-action="workouts-by-exercise" data-id="${card.id}">Тренировки с этим упражнением · ${count}</button>`:"";
 return `<div class="modal-backdrop" data-close-modal><section class="bottom-sheet technique-sheet exercise-data-card" role="dialog" aria-modal="true" aria-labelledby="exerciseCardTitle">
 <div class="sheet-handle"></div><div class="sheet-head"><div><p class="eyebrow">Техника упражнения</p><h2 id="exerciseCardTitle">${esc(card.name)}</h2></div><button class="close-button" data-close-modal aria-label="Закрыть">×</button></div>
 ${a?`<figure data-art-contract="exercise-3x2"><img class="v2-photo" src="${esc(a.src)}" alt="${esc(a.alt)}" width="1200" height="800"><figcaption>${coaches[card.trainerId]}${phases[a.phase]?" · "+phases[a.phase]:""}</figcaption></figure>`:`<p class="v2-network">Обложка на проверке. ${esc(card.review)}</p>`}
 <p>${esc(card.description)}</p>
 <dl class="exercise-data-facts"><div><dt>Уровень</dt><dd>${exerciseLevels[card.difficulty]}</dd></div><div><dt>Инвентарь</dt><dd>${esc(gear(card.equipmentOptions))}</dd></div>
 <div><dt>Основные мышцы</dt><dd>${esc(card.primaryMuscle.name)}</dd></div><div><dt>Дополнительные</dt><dd>${esc(card.secondaryMuscles.map(m=>m.name).join(", "))}</dd></div></dl>
 <h3>Техника</h3><ol class="exercise-data-steps">${card.technique.map(step=>`<li>${esc(step)}</li>`).join("")}</ol>
 <h3>Ошибки и исправления</h3><ul class="exercise-data-steps">${card.mistakes.map(({mistake,fix})=>`<li><b>${esc(mistake)}.</b> ${esc(fix)}</li>`).join("")}</ul>
 ${legacy?.contraindication?`<p class="safety-note">${esc(legacy.contraindication)}${legacy.alternative?` <b>Вариант:</b> ${esc(legacy.alternative)}.`:""}</p>`:""}
 ${linked}</section></div>`;
}
