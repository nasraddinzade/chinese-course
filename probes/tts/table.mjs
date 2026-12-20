// Сводка пробы 0.1: ошибки чтения за вычетом мест, где прибор ошибается и на заведомо верном чтении.
import fs from 'node:fs';
const B = (process.env.CHINESE_COURSE_DATA || 'D:/chinese-course-data') + '/probes/tts/';
const v = JSON.parse(fs.readFileSync(B + 'verify.json', 'utf8')), ctl = JSON.parse(fs.readFileSync(B + 'control.json', 'utf8'));
// Слепое пятно: слог помечен в контроле «читаем по эталонному пиньиню» хотя бы у двух голосов из пяти.
const cnt = {}; const add = (id, r) => [...new Set([...r.sound_wrong, ...r.tone_wrong])].forEach((i) => { cnt[id + ':' + i] = (cnt[id + ':' + i] || 0) + 1; });
ctl.rows.filter((r) => r.kind === 'good').forEach((r) => add(r.id, r));
for (const k of ['kokoro-pinyin/zf_001', 'kokoro-pinyin/zm_010']) Object.entries(v[k].rows).forEach(([id, r]) => add(id, r));
const blind = new Set(Object.entries(cnt).filter(([, n]) => n >= 2).map(([k]) => k));
const P = Object.fromEntries(JSON.parse(fs.readFileSync(new URL('../common/phrases.json', import.meta.url), 'utf8')).phrases.map((p) => [p.id, p.pinyin.split(' ')]));
console.log('слепых мест прибора:', blind.size, [...blind].map((k) => { const [id, i] = k.split(':'); return `${id}/${P[id][i]}`; }).join(' '));
for (const [k, { rows, stat }] of Object.entries(v)) {
  let s = 0, t = 0, n = 0; const ph = new Set(), list = [];
  for (const [id, r] of Object.entries(rows)) { n += r.n; for (const i of r.sound_wrong) if (!blind.has(id + ':' + i)) { s++; ph.add(id); list.push(`${id}/${P[id][i]}`); } for (const i of r.tone_wrong) if (!blind.has(id + ':' + i)) { t++; list.push(`${id}/${P[id][i]}(тон)`); } }
  const extra = Object.values(rows).reduce((a, r) => a + r.asr_extra, 0), miss = Object.values(rows).reduce((a, r) => a + r.asr_wrong.length, 0);
  console.log(`${k.padEnd(22)} звук ${s}, тон ${t} из ${n}; распознавание: пропущено/чужих ${miss}, лишних ${extra} | ${list.join(' ')}`);
}
