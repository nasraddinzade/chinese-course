// Перевод интерфейса. Исходник русский: tr('Дальше'). Словари лежат в JSON рядом и в пакете, ключ — русская строка.
// Язык задаётся один раз до загрузки экранов (main.jsx); смена языка перезагружает страницу.
import { Fragment } from 'react';

export const LANGS = [['ru', 'Русский'], ['az', 'Azərbaycanca'], ['en', 'English']];
let lang = 'ru', dict = {};
export const getLang = () => lang;
export function setLang(l, ...dicts) { lang = LANGS.some(([x]) => x === l) ? l : 'ru'; dict = lang === 'ru' ? {} : Object.assign({}, ...dicts); document.documentElement.lang = lang; }
const find = (s) => (lang === 'ru' ? s : dict[s] ?? (console.warn('нет перевода:', s), s));
/** tr('Осталось {n}', { n: 5 }) */
export const tr = (s, v) => { const x = find(s); return v ? x.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : x; };
/** То же, но вместо {имени} можно вставить элемент: trx('Впишите: {p}', { p: <b>…</b> }) */
export const trx = (s, v) => find(s).split(/\{(\w+)\}/).map((x, i) => <Fragment key={i}>{i % 2 ? v[x] : x}</Fragment>);
/** Число со словом. В словаре: «слово|слова|слов» → «word|words» или одна форма. */
export function plural(n, one, few, many) {
  if (lang === 'ru') return `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many}`;
  const f = find(`${one}|${few}|${many}`).split('|'); return `${n} ${n === 1 ? f[0] : f.at(-1)}`;
}
/** Сообщения сервера приходят уже переведёнными; эта функция для дат. */
export const locale = () => ({ ru: 'ru', az: 'az-Latn-AZ', en: 'en-GB' })[lang];
