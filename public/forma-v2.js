import {formatWorkoutDuration, historicDuration} from "./workout-timer.js";
import { prescriptionLabel } from "./prescription-label.js";
import { progressSeries } from "./glass-metrics.js?v=glass-9";
import { workoutStatus, recordedRpe } from "./workout-state.js?v=glass-2";
import { todayGlass,glassProgress } from "./glass-views.js?v=glass-9";
import { resolveExercisePhoto, resolveWorkoutPhoto } from "./exercise-cards.js?v=catalog-preview-2-dev-2";
import { trainers, levels, muscles, equipFilters, equipmentLabels, filterCatalog, catalogWorkout, workoutFocusLabel } from './catalog.js?v=catalog-preview-2-dev-2';

// Feather v4.29.2 outlines where applicable (MIT, see /licenses/feather-MIT.txt).
const strokes = {
  arrow:'<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>', next:'<polyline points="9 18 15 12 9 6"/>',
  search:'<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  filter:'<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>', mark:'<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  play:'<polygon points="5 3 19 12 5 21 5 3"/>', pulse:'<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  calendar:'<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  bars:'<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
  person:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  time:'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  dumbbell:'<path d="M3 9v6m4-9v12m10-12v12m4-9v6M7 12h10"/>',
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  info:'<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  pause:'<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>', check:'<polyline points="20 6 9 17 4 12"/>',
  chest:'<path d="M12 5v7M4 9l3-3 5 3 5-3 3 3-2 6-6 1-6-1Z"/>',
  back:'<path d="M12 3v17M8 4 4 8l2 6 4 2m6-12 4 4-2 6-4 2"/>',
  legs:'<path d="m6 4-1 8 2 8m5-15-2 7v8m8-16 1 8-2 8m-5-15 2 7v8"/>',
  shoulders:'<path d="M4 15c0-4 3-7 8-7s8 3 8 7M8 13l-2 7m10-7 2 7"/>',
  arms:'<path d="m4 18 3-7 4 2 3-3-2-4 3-2c4 3 5 7 5 11l-4 5H6Z"/>',
  core:'<path d="M8 4 6 19l6 2 6-2-2-15M9 9h6m-7 4h8m-8 4h8"/>',
  glutes:'<path d="M12 9c-5-5-9 1-8 5 1 5 6 7 8 3 2 4 7 2 8-3 1-4-3-10-8-5Z"/>'
};
export const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(strokes[name] || strokes.dumbbell)+'</svg>';
const esc = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
export const photo = (cover, eager = false) => cover ? '<img class="v2-photo" src="'+esc(cover.src)+'" alt="'+esc(cover.alt)+'" width="'+cover.width+'" height="'+cover.height+'" loading="'+(eager ? 'eager' : 'lazy')+'" decoding="async">' : '<div class="v2-photo-placeholder"><b>FORMA</b></div>';
const cardPhoto = (card, eager, state, miniature = false) => {
  const cover = resolveWorkoutPhoto(state.exerciseCards,state.catalog,card);
  return cover ? photo(miniature && cover.thumb ? {...cover,src:cover.thumb,width:360,height:240} : cover,eager) : '<span class="v2-technique-label">Техника</span>';
};
const ico = (label, action, glyph, attrs = '') => '<button type="button" class="v2-ico" data-action="'+action+'" aria-label="'+esc(label)+'" '+attrs+'>'+icon(glyph)+'</button>';
const cta = (label, action, attrs = '') => '<button type="button" class="primary-button v2-cta" data-action="'+action+'" '+attrs+'>'+label+'</button>';
const header = (title, back = '', extra = '') => '<header class="v2-head">'+(back ? ico('Назад', back, 'arrow') : '')+'<h1>'+title+'</h1>'+extra+'</header>';
const chip = (label, key, value, current, extra = '') => '<button type="button" class="v2-chip'+(current===value?' on':'')+'" aria-pressed="'+(current===value)+'" data-'+key+'="'+value+'" '+extra+'>'+label+'</button>';
export const coverSamples = { diana:'diana-core-posterior-chain', ivan:'ivan-chest-triceps' };
const trainerPhoto = id => '<img class="v2-photo" src="/assets/trainers/'+id+'.webp" alt="'+trainers[id]+'" width="650" height="711" decoding="async">';
const saved = (id, state) => ico(state.saved.includes(id) ? 'Убрать из избранного' : 'В избранное', 'catalog-save', 'mark', 'data-id="'+esc(id)+'" aria-pressed="'+state.saved.includes(id)+'"');
const empty = (label, text) => '<article class="v2-panel v2-empty"><h2>'+label+'</h2><p>'+text+'</p></article>';

export function homeView(s, today, library) {
  const relevant = s.catalog.find(c=>c.id===coverSamples[s.trainer]) || s.catalog[0];
  const specific = today?.exercises.map(e=>resolveExercisePhoto(s.exerciseCards,s.catalog,e.id,s.trainer) || resolveExercisePhoto(s.exerciseCards,s.catalog,e.id)).find(Boolean);
  const artMarkup = specific ? photo(specific,true) : "";
  return '<section class="v2-page v2-home"><header class="v2-wordmark"><strong>FORMA <i>AI</i></strong>'+ico('Мой профиль','go-profile','person')+'</header>'
   +todayGlass(s)
   +(s.activeWorkout || today?cta(s.activeWorkout?'Продолжить тренировку':'Начать тренировку','start-workout'):cta('Подобрать тренировку','go-catalog'))
   +'<div class="v2-quick">'+[['play','Тренировки','go-catalog'],['calendar','Моя программа','plan'],['bars','Прогресс','go-progress']].map(([i,l,a])=>'<button data-action="'+a+'">'+icon(i)+'<span>'+l+'</span></button>').join('')+'</div>'
   +'<h2 class="v2-section-label">'+(today ? 'Тренировка дня по программе' : 'Рекомендуем из каталога')+'</h2>'
   +(today ? '<button class="v2-feature" data-action="start-workout">'+artMarkup+'<span><b>'+esc(today.title)+'</b><small>'+today.exercises.length+' упражнений · '+today.duration+' мин</small></span></button>'
   : relevant ? '<button class="v2-feature" data-action="catalog-open" data-id="'+relevant.id+'">'+cardPhoto(relevant,true,s)+'<span><b>'+esc(relevant.title)+'</b><small>'+relevant.exercises.length+' упражнений · '+relevant.durationMinutes+' мин</small></span></button>' : empty('Каталог загружается','Открой приложение с подключением к интернету.'))
   +'<div class="v2-home-links"><button class="secondary-button" data-action="go-trainers">'+icon('person')+' Выбор тренера</button><button class="secondary-button" data-action="go-coach">'+icon('pulse')+' '+(s.config.aiEnabled?'AI-коуч':'Помощник')+'</button></div></section>';
}

export function trainersView(s) {
  return '<section class="v2-page">'+header('Выбери тренера','trainer-back')+'<p class="subtle">Твой проводник в тренировках</p><div class="v2-trainers">'
    +Object.entries(trainers).map(([id,name])=>'<button class="v2-trainer" data-action="trainer-select" data-id="'+id+'" aria-pressed="'+(s.trainer===id)+'">'+trainerPhoto(id)+'<span><b>'+name+'</b><small>'+(id==='diana'?'Сила · Тонус · Осанка':'Сила · Масса · Выносливость')+'</small></span><i class="v2-check">'+(s.trainer===id?icon('check'):'')+'</i></button>').join('')
    +'</div><ul class="v2-benefits"><li>'+icon('target')+' Каталог тренировок выбранного тренера</li><li>'+icon('bars')+' Подбор по уровню и оборудованию</li><li>'+icon('pulse')+' Журнал тренировок и прогресс</li></ul>'
    +cta('Продолжить','trainer-done')+'</section>';
}

export function catalogView(s, library) {
  return '<section class="v2-page">'+header('Тренировки','',ico('Поиск','catalog-search','search')+ico('Фильтры','go-filters','filter'))
   +'<button class="secondary-button" data-action="go-exercise-library">Каталог упражнений</button>'
   +(s.filters.exerciseId ? '<button class="text-button" data-action="clear-workout-exercise">Сбросить: '+esc(library.get(s.filters.exerciseId)?.name || 'упражнение')+' ×</button>' : '')
   +'<form id="catalogSearch" class="v2-search" '+(s.showSearch||s.filters.query?'':'hidden')+'><label for="catalogQuery" class="v2-sr">Поиск тренировок</label><input type="search" id="catalogQuery" placeholder="Тренировка или упражнение" value="'+esc(s.filters.query)+'"><button class="v2-ico" data-action="search-clear" type="button" aria-label="Очистить поиск">×</button></form>'
   +'<div class="v2-chips" aria-label="Тренеры">'+chip('Все','v2-trainer-filter','',s.filters.trainer)+Object.entries(trainers).map(([id,name])=>chip(name,'v2-trainer-filter',id,s.filters.trainer)).join('')+'</div>'
   +'<div class="v2-chips" aria-label="Вид тренировок">'+[['','Любые'],['strength','Силовые'],['bodyweight','Свой вес'],['saved','Избранное'],...(s.profile?[['compatible','Новые по инвентарю']]:[])].map(([id,name])=>chip(name,'v2-mode-filter',id,s.filters.mode)).join('')+'</div>'
   +'<div id="catalogResults">'+catalogResults(s,library)+'</div></section>';
}
export function catalogResults(s, library) {
  const rows = filterCatalog(s.catalog,{...s.filters,saved:s.saved,profile:s.profile},library);
  return '<p class="v2-results-note" role="status">'+(!s.catalog.length?'Каталог недоступен':rows.length+' из '+s.catalog.length+' тренировок')+'</p>'
   +(!rows.length ? empty('Тренировки не найдены',s.catalog.length?'Измени запрос или фильтры.':'Для первого открытия нужно подключение к сети.')
   : '<div class="v2-results">'+rows.map((c,i)=>'<article class="v2-result"><button class="v2-result-main" data-action="catalog-open" data-id="'+c.id+'">'+cardPhoto(c,i<5,s,true)+'<span><b>'+esc(c.title)+'</b><small>'+esc(c.trainerName)+' · '+esc(workoutFocusLabel(c))+'</small><small class="v2-duration">'+c.durationMinutes+' мин'+(c.visualReview?' · Проверка фото':'')+'</small></span></button>'+saved(c.id,s)+'</article>').join('')+'</div>');
}

export function filtersView(s, library) {
 const f=s.filterDraft;
 const count=filterCatalog(s.catalog,{...f,saved:s.saved,profile:s.profile},library).length;
 const option=(key,id,label,glyph)=>chip((glyph?icon(glyph):'')+'<span>'+label+'</span>','v2-filter',key+':'+id,key+':'+f[key]);
 return '<section class="v2-page v2-filters">'+header('Фильтр','go-catalog','<button class="text-button" data-action="filters-reset">Сбросить</button>')
 +'<h2>Группа мышц</h2><div class="v2-options">'+option('muscle','','Любые','person')+Object.entries(muscles).map(([id,[l]])=>option('muscle',id,l,id)).join('')+'</div>'
 +'<h2>Уровень сложности</h2><div class="v2-options v2-level">'+option('difficulty','','Любой')+Object.entries(levels).map(([id,l])=>option('difficulty',id,l)).join('')+'</div>'
 +'<h2>Оборудование</h2><div class="v2-options">'+option('equipment','','Любое','target')+Object.entries(equipFilters).map(([id,[l]])=>option('equipment',id,l,id==='bodyweight'?'person':'dumbbell')).join('')+'</div>'
 +cta('Показать тренировки · '+count,'filters-apply')+'</section>';
}

export function detailView(s, card, library) {
 if(!card)return '<section class="v2-page">'+header('Тренировка','go-catalog')+empty('Не найдена','Вернись в каталог.')+'</section>';
 const tabs=[['overview','Описание'],['sets','Подходы'],['tips','Советы']];
 const active=s.activeWorkout, conflict=active&&active.catalogId!==card.id;
 const coverExercise=library.get(card.cover.exerciseId);
 let panel='';
 if(s.detailTab==='overview') panel='<p>'+esc(card.description)+'</p><h2>Рабочие мышцы</h2><ul class="v2-muscles">'+card.muscleGroups.map(name=>'<li>'+esc(name)+'</li>').join('')+'</ul>'+(card.supportingMuscleGroups?.length?'<p class="subtle">Дополнительно: '+esc(card.supportingMuscleGroups.join(', '))+'</p>':'')+(card.warmupMinutes?'<p class="subtle">Разминка: '+card.warmupMinutes+' мин</p>':'')+(card.goal?'<p class="subtle">'+esc(card.goal)+' · '+esc(card.structure)+'</p><p class="subtle">'+esc(card.warmup)+'</p><p class="subtle">Завершение: '+esc(card.cooldown)+'</p>':'');
 if(s.detailTab==='sets') { const prescriptions=new Map(catalogWorkout(card,library).exercises.map(e=>[e.id,e]));panel=card.exercises.map(e=>{const c=s.exerciseCards.find(t=>t.id===e.exerciseId);const variant=c?.illustrationVariants?.bodyweight&&prescriptions.get(e.exerciseId)?.loadMode==='bodyweight'?'bodyweight':null;const picture=resolveExercisePhoto(s.exerciseCards,s.catalog,e.exerciseId,card.trainerId,card,variant)||resolveExercisePhoto(s.exerciseCards,s.catalog,e.exerciseId,null,null,variant);return '<button class="v2-menu-row lg-workout-step" data-exercise="'+e.exerciseId+'">'+(picture?'<i>'+photo(picture)+'</i>':'')+'<span><b>'+esc(c?.name || library.get(e.exerciseId)?.name || e.exerciseId)+'</b><small>'+e.sets+' × '+esc(prescriptionLabel({unit:e.holdSecondsMin != null?'сек.':null,repRange:{min:e.holdSecondsMin??e.repsMin,max:e.holdSecondsMax??e.repsMax},perSide:e.perSide}))+' · отдых '+e.restSeconds+' сек.'+(card.batch?' · RPE '+e.rpeTarget:'')+'</small>'+(c?'<small>'+esc(c.primaryMuscle.name)+'</small>':'')+'</span>'+icon('next')+'</button>';}).join(''); }
 if(s.detailTab==='tips') panel='<ul class="v2-muscles">'+[...(card.safety||[]),...(coverExercise?.cues||[])].map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>';
 return '<section class="v2-page v2-detail"><div class="v2-cover">'+cardPhoto(card,true,s)+ico('К каталогу','go-catalog','arrow')+'</div>'
  +'<header class="v2-detail-head"><h1>'+esc(card.title)+'</h1>'+saved(card.id,s)+'</header><p class="subtle">'+esc(card.trainerName)+' · '+esc(card.focusLabel || card.muscleGroups.join(', '))+'</p>'
  +'<div class="v2-detail-meta"><span>'+icon('time')+card.durationMinutes+' мин</span><span>'+icon('bars')+levels[card.difficulty]+'</span><span>'+icon('dumbbell')+esc(card.equipment.map(k=>equipmentLabels[k]||k).join(', ')||'Свой вес')+'</span></div>'
  +(card.visualReview?'<p class="v2-network" role="note">№119 · Иллюстрация ожидает визуальной проверки</p>':'')
  +'<div class="v2-tabs" aria-label="Информация о тренировке">'+tabs.map(([id,l])=>chip(l,'v2-detail-tab',id,s.detailTab)).join('')+'</div><div class="v2-detail-panel">'+panel+'</div>'
  +(conflict?'<p class="subtle">Сначала заверши или возобнови активную тренировку.</p>':'')
  +cta(active?.catalogId===card.id?'Продолжить тренировку':'Начать тренировку','catalog-start',conflict?'disabled':'')+'</section>';
}

export function progressView(s, library, trainingVolume, now=new Date()) {
 const periods=[['7','Неделя'],['30','Месяц'],['90','3 месяца'],['365','Год']];
 const {logs,history}=progressSeries(s,now);
 const sets=new Map(), palette=['#9159e6','#5a7ce2','#ff8a3d','#ffb86b','#b485de','#6ca6ff','#df639a'];
 const durations=logs.reduce((n,l)=>n+historicDuration(l).countedSeconds,0), volume=logs.reduce((n,l)=>n+(trainingVolume(l)||0),0);
 const excluded=logs.filter(l=>historicDuration(l).source==='legacy').length;
 const hasMeasured=logs.length>excluded;
 const durationMarkup=l=>{
   const info=historicDuration(l), original=info.seconds===null?'':formatWorkoutDuration(info.seconds);
   if(info.source==='legacy')return original ? 'Старое время: '+original+' (не подтверждено)' : 'Время неизвестно';
   return original+(info.source==='partial'?' (только измеренное время)':info.source==='manual'?' (уточнено)':'');
 };
 const editable=l=>['legacy','partial'].includes(historicDuration(l).source) && Number.isSafeInteger(l.logIndex);
 for(const log of logs){
   for(const e of log.entries||[]){
     const muscle=library.get(e.exerciseId)?.primaryMuscle || library.get(e.exerciseId)?.muscle;
     if(!muscle)continue;
     const n=e.sets?.filter(x=>x.done!==false).length || 0;
     if(n)sets.set(muscle,(sets.get(muscle)||0)+n);
   }
 }
 const distribution=[...sets].sort((a,b)=>b[1]-a[1]);
 const shown=distribution.length>6?[...distribution.slice(0,6),['Другие',distribution.slice(6).reduce((n,x)=>n+x[1],0)]]:distribution;
 const sum=shown.reduce((n,x)=>n+x[1],0);let angle=0;
 const stops=shown.map((x,i)=>{const end=angle+x[1]*100/sum;const stop=palette[i]+' '+angle+'% '+end+'%';angle=end;return stop;});
 const measured=(logs.at(-1)?.entries || []).map(recordedRpe).filter(x=>x!==null);
 const last=measured.length ? (measured.reduce((sum,value)=>sum+value,0)/measured.length).toLocaleString("ru-RU",{maximumFractionDigits:1}) : null;
 const stats=[['calendar','Завершено',logs.length],['time','Общее время',(hasMeasured?formatWorkoutDuration(durations):excluded?'—':'0 мин')],['dumbbell','Объём нагрузки',volume.toLocaleString('ru-RU')+' кг·повт.'],['pulse','Средний RPE (посл.)',last??'—']];
 return '<section class="v2-page">'+header('Прогресс')+'<div class="v2-chips v2-period">'+periods.map(([id,l])=>chip(l,'v2-period',id,s.period)).join('')+'</div>'+glassProgress(s,now)+'<div class="v2-stat-grid">'
   +stats.map(([i,k,v])=>'<div class="v2-panel v2-stat">'+icon(i)+'<small>'+k+'</small><strong>'+v+'</strong></div>').join('')
   +'</div>'+(excluded?'<p class="subtle">Записи без подтверждённого времени не включены в общую длительность.</p>':'')
   +'<article class="v2-panel v2-chart"><h2>Группы мышц</h2>'+(!sum?'<p class="subtle">Распределение появится после записи подходов.</p>':'<div class="v2-donut-row"><div class="v2-donut" style="--slices:'+stops.join(',')+'" aria-hidden="true"></div><ul>'+shown.map(([l,n],i)=>'<li><i style="--slice:'+palette[i]+'"></i><span>'+esc(l)+'</span><b>'+Math.round(100*n/sum)+'%</b></li>').join('')+'</ul></div>')+'</article>'
   +'<h2 class="v2-section-label">История</h2>'+(!history.length?'<p class="subtle">Нет записей за этот период.</p>':history.slice().reverse().map(l=>'<article class="v2-menu-row"><span><b>'+esc(l.title)+'</b><small>'+new Date(l.createdAt).toLocaleDateString('ru-RU')+' · '+durationMarkup(l)+' · '+(workoutStatus(l)==='completed'?'Завершена'+(l.pending?' · анализ ожидается':''):'Не завершена')+ '</small>'+(editable(l)?'<button type="button" class="text-button" data-action="edit-workout-duration" data-index="'+l.logIndex+'">Уточнить время</button>':'')+'</span><span>'+((l.entries||[]).filter(e=>e.sets?.some(set=>set.done===true)).length)+' упр.</span></article>').join(''))+'</section>';
}

export function profileView(s) {
 const profile=s.profile, plan=s.plan;
 const rows=[['person','Мои данные','profile-info'],['target','Цели','profile-goals'],['calendar','Программа','plan'],['pulse',s.config.aiEnabled?'AI-коуч':'Помощник','go-coach'],['gear','Настройки','profile-settings'],['info','О приложении','profile-about']];
 return '<section class="v2-page">'+header('Профиль')+'<section class="v2-profile-hero"><div class="v2-avatar">'+trainerPhoto(s.trainer)+'</div><h2>'+esc(profile?.name||'Гость')+'</h2><p class="subtle">Тренер · '+trainers[s.trainer]+'</p>'
 +(plan?'<progress max="'+(plan.cycleWeeks||8)+'" value="'+plan.week+'" aria-label="Неделя тренировочного цикла"></progress><small>'+plan.week+' / '+(plan.cycleWeeks||8)+' недель цикла</small>':'')
 +'<button class="text-button" data-action="go-trainers">Сменить тренера</button></section>'
 +rows.map(([i,l,a])=>'<button class="v2-menu-row" data-action="'+a+'">'+icon(i)+'<span>'+l+'</span>'+icon('next')+'</button>').join('')+'</section>';
}
