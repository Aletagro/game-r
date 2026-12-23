export const MAX_DAYS = Object.freeze([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
export const MONTH_GENITIVE = Object.freeze(['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря']);
export function isBirthday(day, month) {
  return Number.isInteger(day) && Number.isInteger(month) && month >= 1 && month <= 12 && day >= 1 && day <= MAX_DAYS[month - 1];
}
export function hybridKey(day, month) { return `${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`; }
export function resultFromSearch(search) {
  const params = new URLSearchParams(search), day = params.get('day'), month = params.get('month');
  if (!day || !month || !/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month)) return null;
  const result = { day:Number(day), month:Number(month) };
  return isBirthday(result.day, result.month) ? result : null;
}
export function publicResultURL(base, day, month) {
  if (!isBirthday(day,month)) throw new Error('Invalid birthday');
  const url = new URL(base); url.search = ''; url.hash = ''; url.searchParams.set('day',String(day)); url.searchParams.set('month',String(month)); return url.href;
}
export function formatBirthday(day, month) { return `${day} ${MONTH_GENITIVE[month-1]}`; }
