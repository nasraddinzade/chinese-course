// Сверка открытых выгрузок с официальным PDF «HSK 考试大纲» (2025-11). Вход: текст PDF (pypdf).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../../engine/claude.mjs';
import { loadHsk, forms } from '../../packs/zh/build/hsk.mjs';

const t = fs.readFileSync(path.join(DATA_DIR, 'hsk/syllabus-b/s.txt'), 'utf8').split('\n');
const from = t.findIndex((l, i) => i > 2900 && l.includes('词汇大纲')), to = t.findIndex((l, i) => i > 20000 && l.includes('语法大纲'));
const official = new Map(); const nums = []; let odd = 0;
for (const l of t.slice(from, to)) {
  // «7 1（4） 半 bàn 数» — номер, уровень (в скобках: другие значения на других уровнях), слово
  const m = l.trim().match(/^(\d+)\s+(\d)(?:—9)?(?:（[^）]*）)?\s+([^\sa-zāáǎàēéěèīíǐìōóǒò]+)/u);
  if (!m || !/\p{Script=Han}/u.test(m[3])) { if (/^\d+\s+\d/.test(l.trim())) odd++; continue; }
  nums.push(Number(m[1]));
  for (const f of forms(m[3])) if (!official.has(f) || official.get(f) > +m[2]) official.set(f, +m[2]);
}
const seen = new Set(nums); const miss = []; for (let i = 1; i <= 2000; i++) if (!seen.has(i)) miss.push(i);
console.log('строк', nums.length, 'не разобрано', odd, 'последний номер', Math.max(...nums), 'пропуски номеров 1..2000:', miss.length, miss.slice(0, 15).join());
const { exam, exam2 } = loadHsk();
for (const [name, m] of [['bezlant', exam], ['fxbin', exam2]]) {
  const bad = [...m].filter(([w, l]) => l <= 4 && official.get(w) !== l), lost = [...official].filter(([w, l]) => l <= 4 && !m.has(w));
  console.log(name, 'слов 1–4:', [...m].filter((x) => x[1] <= 4).length, 'расходятся с PDF:', bad.length, bad.slice(0, 12).map(([w, l]) => `${w}:${l}≠${official.get(w)}`).join(' '), '| в PDF есть, в выгрузке нет:', lost.length, lost.slice(0, 12).map((x) => x.join(':')).join(' '));
}
