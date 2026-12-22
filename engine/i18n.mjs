// Языки объяснений. Исходник русский, словари «русская строка» → перевод: engine/i18n/<язык>.json и такой же у пакета.
import fs from 'node:fs';

export const LANGS = ['ru', 'az', 'en'];
const cache = new Map(), read = (url) => { const k = String(url); if (!cache.has(k)) cache.set(k, fs.existsSync(url) ? JSON.parse(fs.readFileSync(url, 'utf8')) : {}); return cache.get(k); };
/** makeT('az', new URL('./i18n/', …)) → t('Урок {n}', { n: 3 }). Нет перевода — русская строка. */
export function makeT(lang, extraDir) {
  const d = lang === 'ru' || !LANGS.includes(lang) ? {} : { ...read(new URL(`./i18n/${lang}.json`, import.meta.url)), ...(extraDir ? read(new URL(`${lang}.json`, extraDir)) : {}) };
  return (s, v) => { const x = d[s] ?? s; return v ? x.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : x; };
}
