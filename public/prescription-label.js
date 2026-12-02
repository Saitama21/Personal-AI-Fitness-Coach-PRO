// Presentation only. Preserve the exact numbers, ranges and units in saved plans.
const timeKinds = /^(?:сек(?:унд[аы]?)?\.?|с|s|min|м(?:ин(?:ут[аы]?)?\.?)?)$/i;
const minutes = /^(?:min|м(?:ин(?:ут[аы]?)?\.?)?)$/i;
const suffix = /(?:\s*(?:\/\s*(?:ног[ау]|рук[ау]|сторон[ау])|на\s+(?:каждую\s+)?(?:сторону|ногу|руку)))\s*$/iu;
const range = /^(\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?))?\s*(.*?)$/u;
const number = x => typeof x === 'number' ? (Number.isFinite(x) && x >= 0 ? String(x) : '') : /^\d+(?:[.,]\d+)?$/.test(String(x ?? '')) ? String(x) : '';
const ru = new Intl.PluralRules('ru');
function unitLabel(kind, text) {
  const n = Number(text.replace(',', '.'));
  const form = ru.select(n);
  if (kind === 'minutes') return form === 'one' ? 'минута' : form === 'few' ? 'минуты' : 'минут';
  if (kind === 'seconds') return form === 'one' ? 'секунда' : form === 'few' ? 'секунды' : 'секунд';
  return form === 'one' ? 'повторение' : form === 'few' ? 'повторения' : 'повторений';
}
export function prescriptionLabel(p = {}) {
  const raw = String(p.target ?? p.defaultReps ?? '').trim();
  const side = p.perSide === true || suffix.test(raw) || (p.perSide == null && p.laterality === "unilateral");
  const parsed = raw.replace(suffix, '').match(range);
  const spec = p.repRange;
  const min = parsed?.[1] || number(spec?.min);
  const max = parsed?.[2] || (parsed ? min : number(spec?.max) || min);
  if (!min) return raw;
  const explicit = parsed?.[3]?.trim();
  const unit = explicit && timeKinds.test(explicit) ? explicit : p.unit;
  const kind = minutes.test(unit ?? '') ? 'minutes' : timeKinds.test(unit ?? '') ? 'seconds' : 'reps';
  // If old records contain a custom unit, do not silently recast it as repetition.
  if (explicit && !timeKinds.test(explicit) && !/^(?:повт\.?|повторени[еяй])$/iu.test(explicit)) return raw;
  return (min === max ? min : min+'–'+max) + ' '+unitLabel(kind,max)+(side?' на каждую сторону':'');
}
