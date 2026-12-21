// Записи живых носителей для контроля тонов. Слоги: Chen Wang (audio-cmn, CC BY-SA 4.0) и набор davinfifield (Unlicense);
// двусложные слова: Yue Tan (audio-cmn, CC BY-SA 4.0). Качаем только нужное, уже скачанное пропускаем.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../../engine/claude.mjs';
import { parseCsv } from '../../packs/zh/build/hsk.mjs';
import { syllables } from '../../packs/zh/pinyin.mjs';

const OUT = path.join(DATA_DIR, 'probes', 'tones', 'human');
const CMN = 'https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/', DAV = 'https://raw.githubusercontent.com/davinfifield/mp3-chinese-pinyin-sound/master/mp3/';
const SYL = 'ma yi tang da fei shi hao guo ba bao bi chi chu deng fan fu ge hua ji jia jie ke li liu mi pao qi qian qing tu wan wei wu xi xiang xie yan you yu zhi zhu'.split(' ');
const have = new Set((await (await fetch('https://api.github.com/repos/hugolpz/audio-cmn/git/trees/HEAD?recursive=1')).json()).tree.map((x) => x.path));
const jobs = [], words = [];
for (const s of SYL) for (const t of [1, 2, 3, 4]) {
  if (have.has(`64k/syllabs/cmn-${s}${t}.mp3`)) jobs.push([`${CMN}syllabs/cmn-${s}${t}.mp3`, `chen/${s}${t}.mp3`]);
  jobs.push([`${DAV}${s}${t}.mp3`, `davin/${s}${t}.mp3`]);
}
const count = {};
// Слова страницы тонов: диктор там тоже живой.
for (const it of JSON.parse(fs.readFileSync(new URL('./items.json', import.meta.url), 'utf8'))) {
  if (it.syl.length === 2 && have.has(`64k/hsk/cmn-${it.text}.mp3`)) jobs.push([`${CMN}hsk/cmn-${encodeURIComponent(it.text)}.mp3`, `yue/${it.text}.mp3`]);
}
for (const r of parseCsv(fs.readFileSync(path.join(DATA_DIR, 'hsk/fxbin/all.csv'), 'utf8'))) {
  if (!/^\p{Script=Han}{2}$/u.test(r.word) || /[一不儿]/.test(r.word) || Number(r.hsk3_level[0]) > 5 || !have.has(`64k/hsk/cmn-${r.word}.mp3`)) continue;
  const s = syllables(r.pinyin); if (s?.length !== 2) continue;
  const k = s.map((x) => x.at(-1)).join(''); if ((count[k] = (count[k] || 0) + 1) > 18) continue;
  // Третий перед третьим звучит как второй: метка должна быть по звучанию.
  words.push({ w: r.word, syl: [k === '33' ? s[0].replace('3', '2') : s[0], s[1]].map((x) => x.replace('ü', 'v')) });
  jobs.push([`${CMN}hsk/cmn-${encodeURIComponent(r.word)}.mp3`, `yue/${r.word}.mp3`]);
}
for (const d of ['chen', 'davin', 'yue']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
let ok = 0, bad = 0, i = 0;
await Promise.all(Array.from({ length: 16 }, async () => {
  while (i < jobs.length) {
    const [url, f] = jobs[i++], file = path.join(OUT, f);
    if (fs.existsSync(file)) { ok++; continue; }
    const r = await fetch(url).catch(() => null);
    if (r?.ok) { fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); ok++; } else bad++;
  }
}));
fs.writeFileSync(path.join(OUT, 'words.json'), JSON.stringify(words.filter((w) => fs.existsSync(path.join(OUT, 'yue', w.w + '.mp3')))));
console.log('скачано', ok, 'нет', bad, 'слов', words.length, count);
