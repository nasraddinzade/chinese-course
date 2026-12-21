// Пиньинь: разбор на слоги, запись знаками, сравнение со словарями и то, как фраза звучит на самом деле.
// Нужен и при сборке уроков, и в приложении (диктант пиньинем). Слог внутри кода — «hao3», тон 5 нейтральный.

import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pinyin } from 'pinyin-pro';

export const han = (s) => (String(s ?? '').match(/\p{Script=Han}/gu) || []).join('');
const MARK = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 };
const VOWEL = 'aeiouü';
const INI = ['zh', 'ch', 'sh', ...'bpmfdtnlgkhjqxrzcsyw'];
const FIN = new Set('a o e ai ei ao ou an en ang eng er i ia ie iao iu ian in iang ing iong u ua uo uai ui uan un uang ong ü üe ue üan ün'.split(' '));

function isSyl(s) {
  const r = s.length > 2 && s.endsWith('r') && s !== 'er' ? s.slice(0, -1) : s; // эризация
  if (['er', 'a', 'o', 'e', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'ng', 'm'].includes(r)) return true;
  const i = INI.find((x) => r.startsWith(x));
  return !!i && FIN.has(r.slice(i.length));
}
function split(L) { // самый длинный слог вперёд, с возвратом; в слоге не больше одного знака тона
  if (!L.length) return [];
  for (let n = Math.min(7, L.length); n > 0; n--) {
    const a = L.slice(0, n), s = a.map((x) => x.c).join(''), tones = a.filter((x) => x.t);
    if (!isSyl(s) || tones.length > 1) continue;
    // Слог внутри слова, начинающийся с гласной, отделяют апострофом, значит разрез перед гласной неверен.
    if (n < L.length && VOWEL.includes(L[n].c)) continue;
    const rest = split(L.slice(n));
    if (rest) return [s + (tones[0]?.t || 5), ...rest];
  }
  return null;
}
/** Строка пиньиня → слоги «hao3». Не разобралось — null. */
export function syllables(py) {
  const out = [];
  for (const word of String(py ?? '').normalize('NFC').toLowerCase().replace(/[’']/g, ' ').split(/[^\p{L}\p{M}]+/u).filter(Boolean)) {
    const letters = [];
    for (const ch of word.normalize('NFD')) {
      if (MARK[ch]) letters.at(-1).t = MARK[ch];
      else if (ch === '\u0308') letters.at(-1).c = 'ü';
      else letters.push({ c: ch, t: 0 });
    }
    const parts = split(letters);
    if (!parts) return null;
    out.push(...parts);
  }
  return out;
}

const SIGNS = { a: 'āáǎàa', e: 'ēéěèe', i: 'īíǐìi', o: 'ōóǒòo', u: 'ūúǔùu', ü: 'ǖǘǚǜü' };
/** «hao3» → «hǎo»: знак на a или e, на o в ou, иначе на последней гласной. */
export function mark(s) {
  const t = Number(s.slice(-1)), b = s.slice(0, -1).replace(/v/g, 'ü');
  const ae = b.search(/[ae]/), at = ae >= 0 ? ae : b.includes('ou') ? b.indexOf('o') : Math.max(...[...'iouü'].map((c) => b.lastIndexOf(c)));
  return at < 0 ? b : b.slice(0, at) + SIGNS[b[at]][t - 1] + b.slice(at + 1);
}

/** 哪儿 → nar3: 儿 сливается с предыдущим слогом. */
export function mergeEr(text, syl) {
  const h = [...han(text)], out = [];
  syl.forEach((s, i) => { if (h[i] === '儿' && i && /^er/.test(s) && !['女', '幼', '婴'].includes(h[i - 1])) out[out.length - 1] = out.at(-1).replace(/(\d)$/, 'r$1'); else out.push(s); });
  return out;
}
const byPro = (text) => mergeEr(text, pinyin(han(text), { toneType: 'num', type: 'array', toneSandhi: false }).map((s) => s.replace(/0$/, '5').replace(/v/g, 'ü')));

/** Второе мнение: pypinyin одним запуском на все строки. Нет Python — честно null, а не «совпало». */
export function byPypinyin(texts) {
  const py = path.join(process.env.CHINESE_COURSE_DATA || 'D:\\chinese-course-data', 'venvs', 'main', 'Scripts', 'python.exe');
  const code = "import sys,json\nfrom pypinyin import lazy_pinyin,Style\nt=json.loads(sys.stdin.buffer.read())\nsys.stdout.buffer.write(json.dumps([lazy_pinyin(x,style=Style.TONE3,neutral_tone_with_five=True,v_to_u=True,tone_sandhi=False) if x else [] for x in t]).encode())";
  const r = spawnSync(py, ['-c', code], { input: JSON.stringify(texts.map(han)), maxBuffer: 1e8, windowsHide: true });
  if (r.status !== 0) return null;
  return JSON.parse(r.stdout.toString()).map((s, i) => mergeEr(texts[i], s));
}

/** Слова текста жадно по словарю. */
export function segment(text, has) {
  const out = [];
  for (const run of String(text).split(/[^\p{Script=Han}]+/u).filter(Boolean)) for (let i = 0; i < run.length;) { let n = Math.min(6, run.length - i); while (n > 1 && !has(run.slice(i, i + n))) n--; out.push(run.slice(i, i + n)); i += n; }
  return out;
}

/** Слоги фразы без латиницы: bug, APP в пиньине повторяются как есть. */
export function phraseSyllables(text, py) {
  const latin = new Set((String(text).match(/[A-Za-z]+/g) || []).map((x) => x.toLowerCase()));
  const s = syllables(String(py).split(/\s+/).filter((w) => !latin.has(w.replace(/[^A-Za-z]/g, '').toLowerCase()) || /[^\x00-\x7F]/.test(w)).join(' '));
  return s && mergeEr(text, s);
}

/**
 * Список { where, text, py } против двух словарей. official: Map слово → [чтения] снимает споры о нейтральном тоне.
 * error — такого чтения у иероглифа нет; review — чтение возможное, но словари выбрали другое.
 */
export function pinyinIssues(list, { second = byPypinyin, official = new Map() } = {}) {
  const b2 = second(list.map((p) => p.text)), out = [];
  if (!b2) return [{ level: 'error', where: 'пиньинь', what: 'pypinyin недоступен: второй проверки не было' }];
  const known = (text) => segment(text, (w) => official.has(w)).flatMap((w) => {
    const all = (official.get(w) || []).map((p) => mergeEr(w, syllables(p) || [])), n = mergeEr(w, [...w].map((c) => (c === '儿' ? 'er2' : 'x1'))).length;
    return Array.from({ length: n }, (_, k) => new Set(w.length > 1 ? all.filter((s) => s.length === n).map((s) => s[k]) : []));
  });
  list.forEach((p, i) => {
    const mine = phraseSyllables(p.text, p.py), a = byPro(p.text), b = b2[i], add = (level, what, extra = {}) => out.push({ level, where: p.where, what, ...extra });
    if (!mine) return add('error', `«${p.text}»: пиньинь не разбирается: ${p.py}`);
    if (mine.length !== a.length) return add('error', `«${p.text}»: слогов ${mine.length}, нужно ${a.length}: ${p.py}`);
    const off = known(p.text), chars = [...han(p.text)].filter((c, n) => !(c === '儿' && n));
    mine.forEach((s, k) => {
      if (s === a[k] || s === b[k] || off[k]?.has(s)) return;
      const ch = a.length === chars.length ? chars[k] : '', can = pinyin(ch || '', { multiple: true, type: 'array', toneType: 'num' }).map((x) => x.replace(/0$/, '5').replace(/v/g, 'ü'));
      const soft = s.slice(0, -1) === a[k].slice(0, -1) && (s.endsWith('5') || a[k].endsWith('5'));
      add(soft || can.includes(s.replace(/r(\d)$/, '$1')) ? 'review' : 'error', `«${p.text}», слог ${k + 1}: ${s}, словари ${a[k]} и ${b[k]}`, { text: p.text, k, ch: ch || chars[k], got: s, dict: [...new Set([a[k], b[k]])] });
    });
  });
  return out;
}

/**
 * Как это звучит: 不 и 一 меняют тон, третий перед третьим становится вторым.
 * Возвращает части для диктора: слоги, знаки препинания и латиницу. Письменный пиньинь остаётся словарным.
 */
export function spoken(text, py) {
  const syl = phraseSyllables(text, py); if (!syl) throw new Error(`пиньинь не разбирается: ${text} / ${py}`);
  const out = [], at = []; let k = 0;
  for (const m of String(text).matchAll(/[A-Za-z][A-Za-z ]*[A-Za-z]|[A-Za-z]|\p{Script=Han}|[，、：；。！？…]/gu)) {
    const c = m[0];
    if (/^[A-Za-z]/.test(c)) out.push({ latin: c });
    else if (/\p{Script=Han}/u.test(c)) {
      if (c === '儿' && k && /r\d$/.test(syl[k - 1]) && !/^er\d/.test(syl[k - 1])) continue;
      at.push({ i: out.length, c }); out.push(syl[k++]);
    } else out.push({ '，': ',', '、': ',', '：': ',', '；': ',', '。': '.', '！': '!', '？': '?', '…': '.' }[c]);
  }
  if (k !== syl.length) throw new Error(`слоги не легли на иероглифы: ${text} / ${py}`);
  const isSyllable = (x) => typeof x === 'string' && /\d$/.test(x);
  at.forEach(({ i, c }, n) => {
    const next = isSyllable(out[i + 1]) ? out[i + 1] : null, prev = at[n - 1]?.c, nc = at[n + 1]?.c;
    if (c === '不' && next?.endsWith('4')) out[i] = 'bu2';
    if (c === '一' && next) {
      if (prev && prev === nc) out[i] = 'yi5'; // 看一看
      else if (!'第十二三四五六七八九零期'.includes(prev || '-') && !'二三四五六七八九十月号点零'.includes(nc)) out[i] = next.endsWith('4') || nc === '个' ? 'yi2' : 'yi4';
    }
  });
  for (let i = 0; i < out.length - 1; i++) if (isSyllable(out[i]) && isSyllable(out[i + 1]) && out[i].endsWith('3') && out[i + 1].endsWith('3')) out[i] = out[i].slice(0, -1) + '2';
  return out;
}

/** Ввод ученика → слоги без тонов или с тонами: «ni3 hao3», «nǐ hǎo», «nihao». */
export function typedSyllables(input) {
  const s = String(input).toLowerCase().replace(/v/g, 'ü').replace(/u:/g, 'ü').trim();
  if (/\d/.test(s)) return (s.match(/[a-zü]+[0-5]?/g) || []).flatMap((x) => { const t = x.match(/\d$/)?.[0], p = syllables(x.replace(/\d$/, '')); return p ? p.map((y, i) => y.slice(0, -1) + (i === p.length - 1 && t ? (t === '0' ? 5 : t) : 5)) : ['?5']; });
  return syllables(s);
}
