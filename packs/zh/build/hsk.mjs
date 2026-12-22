// Списки HSK: новый экзаменационный (ноябрь 2025), стандарт 2021 года (GF0025-2021) и старый HSK 2.0.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../../../engine/claude.mjs';

const dir = path.join(DATA_DIR, 'hsk');

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift().map((h) => h.replace(/^\uFEFF/, ''));
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const read = (...p) => fs.readFileSync(path.join(dir, ...p), 'utf8');
/** Списки для сверки плана. Урокам и переводам они не нужны, поэтому у нового пользователя их может не быть. */
const extra = (...p) => (fs.existsSync(path.join(dir, ...p)) ? parseCsv(read(...p)) : []);
const lvl = (s) => Number(String(s).match(/\d/)?.[0] || 9);
const put = (m, w, l) => { const k = w.trim(); if (k && (!m.has(k) || m.get(k) > l)) m.set(k, l); };
/** «爸爸|爸», «有（一）点儿», «好2» → все формы записи. */
export const forms = (w) => w.split(/[|/｜、]/).flatMap((x) => {
  const y = x.replace(/[\d¹²³]/g, '').trim();
  return /[（(]/.test(y) ? [y.replace(/[（(].*?[）)]/g, ''), y.replace(/[（()）]/g, '')] : [y];
});

export function loadHsk() {
  const exam = new Map(), exam2 = new Map(), std = new Map(), old = new Map(), py = new Map();
  for (const r of parseCsv(read('bezlant', 'all.csv'))) {
    const f = forms(r.simplified);
    for (const x of f) put(exam, x, lvl(r.level));
    if (f.length === 1) py.set(f[0], [...(py.get(f[0]) || []), r.pinyin]); // официальное чтение: третье мнение при споре словарей
  }
  // Счётные слова из грамматической части программы (стр. 383, уровень 1): в списке слов их нет отдельной строкой.
  for (const x of ['杯']) put(exam, x, 1);
  for (const r of extra('fxbin', 'all.csv')) { for (const f of forms(r.word)) { put(exam2, f, lvl(r.hsk3_level)); if (/\d/.test(r.hsk2_level)) put(old, f, lvl(r.hsk2_level)); } }
  for (const r of extra('ivankra', 'hsk30.csv')) for (const f of forms(r.Simplified)) put(std, f, lvl(r.Level));
  return { exam, exam2, std, old, py };
}
