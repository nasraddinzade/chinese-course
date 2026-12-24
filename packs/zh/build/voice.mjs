// Озвучка готовых уроков и сверка звука.   node packs/zh/build/voice.mjs [--procs 2] [--again]
// --again перечитывает то, что сверка не подтвердила; --lesson 1 — только один урок, без тренажёра тонов.
// Слова и слоги берём у живых дикторов, фразы читает Kokoro по проверенному пиньиню. Каждый файл слушают две модели распознавания.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import os from 'node:os';
import { DATA_DIR, pythonIn } from '../../../engine/paths.mjs';
import { utterances, prepareCourse, audioKey, WORD_VOICE, SYLLABLE_VOICE } from '../content.mjs';
import { spoken } from '../pinyin.mjs';

const OUT = path.join(DATA_DIR, 'audio', 'zh'), HUMAN = path.join(DATA_DIR, 'audio', 'human'), INDEX = path.join(OUT, 'index.json'), opt = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null), PROCS = Number(opt('--procs')) || (os.totalmem() > 12e9 ? 2 : 1), ONLY = Number(opt('--lesson')) || 0; // процесс занимает около 2 ГБ
const CMN = 'https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/';
for (const d of [OUT, path.join(DATA_DIR, 'lessons')]) fs.mkdirSync(d, { recursive: true }); for (const d of ['yue', 'chen']) fs.mkdirSync(path.join(HUMAN, d), { recursive: true });
const readZh = (f) => JSON.parse(fs.readFileSync(path.join('content/zh', f), 'utf8')), lessons = fs.readdirSync('content/zh/lessons').filter((x) => x.endsWith('.json')).sort().map((f) => readZh(`lessons/${f}`));
prepareCourse(lessons, readZh('curriculum.json'), { notes: readZh('line-notes.json'), life: readZh('life-words.json') });
const jobs = new Map(), v = (p) => p.map((x) => (typeof x === 'string' ? x.replace(/ü/g, 'v') : x));
const add = (voice, text, py, kind, where, parts) => { const key = audioKey(voice, text, py); if (!jobs.has(key)) jobs.set(key, { key, voice, text, kind, where, parts: v(parts ?? spoken(text, py)), out: path.join(OUT, `${key}.mp3`) }); if (kind === 'drill') jobs.get(key).split = true; }; // границы слогов нужны только тому, что ученик повторяет голосом
for (const l of lessons) for (const u of utterances(l)) add(u.voice, u.text, u.py, u.kind, u.where);
// Слова из реплик тоже озвучены: по ним кликают
for (const q of lessons) for (const d of q.days) for (const l of d.dialogue) for (const t of l.tokens) if (/\p{Script=Han}/u.test(t.w)) add(WORD_VOICE, t.w, t.py, 'word', `${d.id} слово ${t.w}`);
for (const s of readZh('signs.json').signs) add(WORD_VOICE, s.c, s.py, 'word', `знак ${s.c}`);
const bank = JSON.parse(fs.readFileSync('content/zh/tones.json', 'utf8'));
for (const b of bank.bases) for (const t of [1, 2, 3, 4]) add(SYLLABLE_VOICE, b + t, b + t, 'syllable', `тоны ${b}${t}`, [b + t]);
for (const p of [...bank.pairs, ...bank.minimal.flat()]) add(WORD_VOICE, p.w, p.py, 'drill', `тоны ${p.w}`);

const index = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : { clips: {}, voices: {} };
for (const k of Object.keys(index.clips)) if (!jobs.has(k)) delete index.clips[k];
const todo = [...jobs.values()].filter((j) => !ONLY || new RegExp(`^(${ONLY}\\.|урок ${ONLY} )`).test(j.where)).filter((j) => !index.clips[j.key] || !fs.existsSync(j.out) || (j.split && index.clips[j.key].rough) || (index.clips[j.key].miss.length > 0 && (process.argv.includes('--again') || (!index.clips[j.key].human && !index.clips[j.key].tried)))).filter((j) => j.kind !== 'syllable' && j.kind !== 'drill' || !index.missing?.includes(j.key));
// Записи людей: что есть в audio-cmn, то и берём
if (todo.some((j) => j.kind !== 'phrase')) {
  // Список готовых записей. GitHub не ответил — просто пробуем каждую
  const tree = await fetch('https://api.github.com/repos/hugolpz/audio-cmn/git/trees/HEAD?recursive=1').then((r) => r.json()).then((j) => j.tree, () => null), have = tree && new Set(tree.map((x) => x.path));
  const q = todo.filter((j) => j.kind !== 'phrase'); let got = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let j; (j = q.pop());) {
      // Слово из одного знака, которого нет среди слов, берём из набора слогов: живой голос лучше синтеза
      const one = j.kind === 'word' && [...j.text].length === 1 && j.parts.length === 1 ? j.parts[0] : null, tries = j.kind === 'syllable' ? [['syllabs', 'chen', j.text]] : [['hsk', 'yue', j.text], ...(one ? [['syllabs', 'chen', one]] : [])];
      for (const [dir, who, name] of tries) {
        const rel = `${dir}/cmn-${name}.mp3`, file = path.join(HUMAN, who, `${name}.mp3`);
        if (!fs.existsSync(file)) { if (have && !have.has(`64k/${rel}`)) continue; const r = await fetch(CMN + rel.split('/').map(encodeURIComponent).join('/')).catch(() => null); if (!r?.ok) continue; fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); }
        j.human = file; got++; break;
      }
    }
  }));
  console.log('живых записей', got);
}
index.missing = [...new Set([...(index.missing || []), ...todo.filter((j) => ['syllable', 'drill'].includes(j.kind) && !j.human).map((j) => j.key)])];
const work = todo.filter((j) => j.human || !['syllable', 'drill'].includes(j.kind)); // тренажёру годятся только живые записи
console.log(`озвучить ${work.length} из ${jobs.size}`);
const save = () => { fs.writeFileSync(INDEX + '.tmp', JSON.stringify(index)); fs.renameSync(INDEX + '.tmp', INDEX); };
let n = 0; const t0 = Date.now(), failed = [];
if (work.length) await Promise.all(Array.from({ length: Math.min(PROCS, work.length) }, () => new Promise((resolve, reject) => {
  const p = spawn(pythonIn(), ['packs/zh/py/voice.py'], { windowsHide: true, env: { ...process.env, PYTHONUTF8: '1' } }); let buf = '', err = '';
  const next = () => { const j = work.shift(); if (j) p.stdin.write(JSON.stringify(j) + '\n'); else p.stdin.end(); };
  p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.ready) { next(); continue; } if (m.error) failed.push(m); else index.clips[m.key] = m.clip; if (++n % 10 === 0) save(); if (n % 50 === 0) { console.log(`${n}, ${Math.round((Date.now() - t0) / 1000)} с`); } next(); } });
  p.stderr.on('data', (d) => { err = (err + d).slice(-1500); }); p.on('exit', (c) => (c ? reject(new Error(err)) : resolve()));
})));
// Середина и размах каждого голоса: нужны, чтобы сравнивать с ним голос ученика
const by = Map.groupBy(Object.values(index.clips).filter((c) => c.semis), (c) => c.voice), med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
index.voices = Object.fromEntries([...by].map(([k, c]) => { const lo = med(c.map((x) => x.semis[0])), hi = med(c.map((x) => x.semis[1])); return [k, { mid: (lo + hi) / 2, range: Math.max(4, hi - lo) }]; }));
save();
const all = [...jobs.values()].filter((j) => index.clips[j.key]), bad = all.filter((j) => index.clips[j.key].miss.length);
const total = all.reduce((a, j) => a + index.clips[j.key].syl.length, 0), missed = bad.reduce((a, j) => a + index.clips[j.key].miss.length, 0);
fs.writeFileSync(path.join(DATA_DIR, 'lessons', 'review-audio.json'), JSON.stringify(bad.map((j) => ({ where: j.where, text: j.text, kind: j.kind, ...index.clips[j.key], file: `${j.key}.mp3` })), null, 1));
console.log(`готово ${all.length} из ${jobs.size}, живых ${all.filter((j) => index.clips[j.key].human).length}, ${Math.round((Date.now() - t0) / 1000)} с; слогов ${total}, не подтвердила ни одна модель ${missed} в ${bad.length} файлах`);
failed.forEach((f) => console.log('ОШИБКА', f.key, f.error));

