// Переводы содержимого. Исходник русский, переводы лежат словарями content/zh/i18n/<язык>/*.json: «русская строка» → перевод.
// Ключ — сама строка (у слов и фраз ещё и китайский текст), поэтому правка русского сразу видна как недостающий перевод.
export const CYR = /[А-Яа-яЁё]/;
const HAN = /\p{Script=Han}/u, SKIP = new Set(['id', 'py', 'url', 'basis', 'official', 'audio', 'syl', 'say_', 'day', 'level']);
const zhOf = (o) => [o.w, o.text, o.zh, o.answer, o.c].find((x) => typeof x === 'string' && HAN.test(x)) || '';

/** Обходит все русские строки. visit({ key, ru, zh, field, set }) — zh нужен и ключу перевода слова, и переводчику как подсказка. */
export function walk(o, visit) {
  if (Array.isArray(o)) { o.forEach((x, i) => (typeof x === 'string' ? CYR.test(x) && visit({ key: x, ru: x, zh: '', field: 'item', set: (v) => { o[i] = v; } }) : walk(x, visit))); return; }
  if (!o || typeof o !== 'object') return;
  for (const k of Object.keys(o)) {
    if (SKIP.has(k)) continue; const s = o[k];
    if (typeof s !== 'string') { walk(s, visit); continue; } if (!CYR.test(s)) continue;
    const zh = k === 'ru' ? zhOf(o) : '', hint = zh || (k === 'why' ? [o.wrong, o.right, o.answer].filter((x) => HAN.test(x || '')).join(' → ') : k === 'explain' ? o.pattern : ['note', 'literal'].includes(k) ? o.text : '') || '';
    visit({ key: zh ? `${zh}|${s}` : s, ru: s, zh: hint, field: k, set: (v) => { o[k] = v; } });
  }
}
/** Часть плана, которую видно в приложении. */
export const planView = (plan) => ({ lessons: plan.lessons.map((l) => ({ title: l.title, can: l.real.can, days: l.days.map((d) => ({ title: d.title })) })), grammar: plan.grammar.map((g) => ({ pattern: g.pattern, note: g.ru })) });
/** Заменяет русские строки на месте. Нет перевода — остаётся русская строка, её адрес уходит в missing. */
export function localize(o, dict, missing) { if (dict) walk(o, (x) => { const t = dict[x.key] ?? dict[x.ru]; if (t) x.set(t); else missing?.push(x.key); }); return o; }

const bag = (s, re) => (String(s).match(re) || []).sort().join('');
/** Механическая проверка перевода: ничего не потеряно и не осталось по-русски. Возвращает список замечаний. */
export function checkTranslation(ru, tr, lang, field = '') {
  const bad = []; if (typeof tr !== 'string' || !tr.trim()) return ['пустой перевод'];
  if (CYR.test(tr)) bad.push('осталась кириллица');
  if (bag(ru, /\p{Script=Han}/gu) !== bag(tr, /\p{Script=Han}/gu)) bad.push('иероглифы не совпадают с исходником');
  if (bag(ru, /\d+/g) !== bag(tr, /\d+/g)) bad.push('цифры не совпадают');
  if ((ru.match(/___/g) || []).length !== (tr.match(/___/g) || []).length) bad.push('пропуск ___ потерян');
  if (['why', 'explain', 'note', 'literal'].includes(field) && /(^|\P{L})(rusca|rus dili|ruscada|Russian)/iu.test(tr)) bad.push('сравнение с русским: нужен язык ученика');
  if (tr.length > ru.length * 2.6 + 30) bad.push('слишком длинно');
  return bad;
}
