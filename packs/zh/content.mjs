// Содержимое курса для движка: уроки, слова, конструкции, тоны, и какой звук к какой фразе относится.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { localize } from './localize.mjs';
import { syllables, phraseSyllables, segment, spoken, mark, han } from './pinyin.mjs';

/** Голоса: у каждого героя свой, у эпизодических людей по полу и по кругу. */
const VOICE = { 'Эмин': 'zm_010', 'тётя Ли': 'zf_024', 'Лю Фан': 'zf_001', 'Ван Лэй': 'zm_020', 'Чэнь Сяомин': 'zm_031', 'мастер Чжао': 'zm_045' };
const EXTRA = { m: ['zm_056', 'zm_061'], f: ['zf_042', 'zf_078'] };
export const NARRATOR = 'zf_001', HERO_VOICE = 'zm_010', WORD_VOICE = 'yue', SYLLABLE_VOICE = 'chen';
const voiceOf = (l) => VOICE[l.who] || EXTRA[l.sex][[...l.who].reduce((a, c) => a + c.codePointAt(0), 0) % 2];

export const audioKey = (voice, text, py) => crypto.createHash('sha1').update(`${voice}|${text}|${String(py).toLowerCase().replace(/\s+/g, ' ').trim()}`).digest('hex').slice(0, 16);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

/** Всё, что в уроке звучит: { x: объект фразы, text, py, voice, kind, where }. Один список и для озвучки, и для приложения. */
export function* utterances(l) {
  const out = (where, x, voice, kind = 'phrase') => ({ where, x, text: x.text ?? x.w, py: x.py ?? x.tokens.map((t) => t.py).join(' '), voice, kind });
  for (const d of l.days) {
    for (const [i, x] of d.dialogue.entries()) yield out(`${d.id} dialogue.${i}`, x, voiceOf(x));
    for (const [i, w] of d.listen.entries()) yield out(`${d.id} listen.${i}`, w, WORD_VOICE, 'word');
    for (const [i, w] of d.words.entries()) { yield out(`${d.id} words.${i}`, w, WORD_VOICE, 'word'); yield out(`${d.id} words.${i}.example`, w.example, NARRATOR); }
    for (const [i, g] of d.grammar.entries()) { for (const [k, e] of g.examples.entries()) yield out(`${d.id} grammar.${i}.examples.${k}`, e, NARRATOR); if (g.exercise?.say) yield out(`${d.id} grammar.${i}.exercise`, g.exercise.say, NARRATOR); }
    for (const [i, e] of d.exercises.entries()) {
      if (e.say) yield out(`${d.id} exercises.${i}.say`, e.say, 'zm_020');
      if (e.type === 'translate') yield out(`${d.id} exercises.${i}.answer`, (e.model ??= { text: e.answer, py: e.py, ru: e.ru }), HERO_VOICE);
      if (e.type === 'react') for (const [k, o] of e.options.entries()) yield out(`${d.id} exercises.${i}.options.${k}`, o, HERO_VOICE);
    }
  }
  for (const [i, h] of l.real.hear.entries()) yield out(`урок ${l.n} hear.${i}`, h, i % 2 ? 'zf_042' : 'zm_056');
  yield out(`урок ${l.n} save`, l.real.save, HERO_VOICE);
}

/** Слова фразы, у которой есть только пиньинь: «wǒ xiǎng hē chá» режет 我想喝茶 на слова по числу слогов. */
export function tokensOf(text, py, has = null) {
  if (has) {
    const syl = phraseSyllables(text, py), out = []; let k = 0; if (!syl) return null;
    for (const m of String(text).matchAll(/[A-Za-z][A-Za-z ]*[A-Za-z]|[A-Za-z]|\p{Script=Han}+/gu)) {
      if (/^[A-Za-z]/.test(m[0])) { out.push({ w: m[0], py: m[0] }); continue; }
      for (const w of segment(m[0], has)) { const n = [...w].filter((c, i) => !(c === '儿' && /r\d$/.test(syl[k + i - 1] || '') && !/^er\d/.test(syl[k + i - 1] || ''))).length; if (!n && out.length) { out.at(-1).w += w; continue; } out.push({ w, py: syl.slice(k, k + n).map(mark).join('') }); k += n; }
    }
    return k === syl.length ? out : null;
  }
  const chars = String(text).match(/[A-Za-z][A-Za-z ]*[A-Za-z]|[A-Za-z]|\p{Script=Han}/gu) || [], out = []; let k = 0;
  for (const word of String(py).split(/\s+/).filter(Boolean)) {
    if (k < chars.length && /^[A-Za-z]/.test(chars[k])) { const latin = chars[k].split(' '), here = word.replace(/[^\p{L}]/gu, ''); if (latin.includes(here)) { if (latin.at(-1) === here) { out.push({ w: chars[k], py: chars[k] }); k++; } continue; } }
    const s = syllables(word); if (!s) return null;
    let w = '';
    for (const x of s) { if (k >= chars.length) return null; w += chars[k++]; if (/r\d$/.test(x) && !/^er\d/.test(x) && chars[k] === '儿') w += chars[k++]; }
    if (w) out.push({ w, py: word.replace(/[^\p{L}\p{M}'’]/gu, '') });
  }
  return k === chars.length ? out : null;
}

/** Слоги для показа: словарный тон и как звучит на самом деле. */
function withSyllables(tokens, text) {
  const py = tokens.map((t) => t.py).join(' '), base = phraseSyllables(text, py); let said = null;
  try { said = spoken(text, py).filter((x) => typeof x === 'string' && /\d$/.test(x)); } catch { /* показываем словарные тоны */ }
  if (!base) return tokens;
  let k = 0;
  return tokens.map((t) => {
    if (!han(t.w)) return t;
    const n = phraseSyllables(t.w, t.py)?.length ?? 0, syl = base.slice(k, k + n), say = (said?.length === base.length ? said : base).slice(k, k + n); k += n;
    return { ...t, syl: syl.map((s) => ({ py: mark(s), t: Number(s.at(-1)) })), ...(say.join() !== syl.join() ? { say: say.map((s) => ({ py: mark(s), t: Number(s.at(-1)) })) } : {}) };
  });
}

/** contentDir — уроки из репозитория, audioDir — готовый звук. Возвращает содержимое в виде, который понимает движок. */
export function loadContent({ contentDir, audioDir, lang = 'ru', t: tt = (s) => s }) {
  const own = lang !== 'ru', dir = path.join(contentDir, 'i18n', lang), planDict = own ? readJson(path.join(dir, 'plan.json'), {}) : null, L = (s) => planDict?.[s] ?? s, missing = [];
  const plan = readJson(path.join(contentDir, 'curriculum.json')), index = readJson(path.join(audioDir, 'index.json'), { clips: {}, voices: {} }), clips = index.clips;
  const days = new Map(), words = new Map(), lines = new Map(), points = new Map(), drills = new Map(), course = [];
  // Словарь для разбивки фраз: весь план и всё, что размечено в репликах
  const vocab = new Set(plan.lessons.flatMap((l) => [...l.days.flatMap((d) => d.words.map((w) => w.w)), ...l.everyday.map((w) => w.w)])), put = (map, id, v) => { if (!map.has(id)) map.set(id, v); };
  for (const p of plan.lessons) {
    const l = readJson(path.join(contentDir, 'lessons', `${String(p.n).padStart(2, '0')}.json`), null);
    for (const d of l?.days || []) { for (const x of d.dialogue) for (const t of x.tokens) vocab.add(t.w); for (const w of [...d.listen, ...d.words]) vocab.add(w.w); }
    course.push({ n: p.n, level: `HSK ${p.hsk}`, title: L(p.title), topic: p.topic, can: L(p.real.can), ready: !!l, days: p.days.map((d) => ({ id: d.id, title: L(d.title) })) });
    if (!l) continue;
    for (const u of utterances(l)) {
      const key = audioKey(u.voice, u.text, u.py); if (clips[key]) u.x.audio = key;
      const t = u.x.tokens || (u.kind === 'word' ? [{ w: u.text, py: u.py }] : tokensOf(u.text, u.py, (w) => vocab.has(w))); if (t) u.x.tokens = withSyllables(t, u.text);
      u.x.text ??= u.text;
    }
    for (const x of l.real.screen) x.tokens = withSyllables(tokensOf(x.text, x.py, (w) => vocab.has(w)) || [], x.text);
    // Голос выбран по русскому имени выше, поэтому перевод только теперь
    if (own) localize(l, { ...readJson(path.join(dir, `${String(p.n).padStart(2, '0')}.json`), {}), ...planDict }, missing);
    for (const d of l.days) {
      const day = { ...d, lesson: l.n, level: `HSK ${l.hsk}`, lessonTitle: l.title, real: l.real, know: l.know };
      day.words = d.words.map((w) => ({ ...w, level: w.hsk ? `HSK ${w.hsk}` : tt('для жизни') })); days.set(d.id, day);
      for (const w of day.words) words.set(w.id, { ...w, day: d.id, lesson: l.n });
      for (const x of d.dialogue) lines.set(x.id, { ...x, day: d.id, lesson: l.n });
      for (const g of d.grammar) points.set(g.id, { ...g, day: d.id, lesson: l.n, level: `HSK ${g.hsk}` });
      for (const w of d.listen) put(words, `w-${w.w}`, { id: `w-${w.w}`, ...w, day: d.id, lesson: l.n, level: tt('на слух') });
      // Слово, по которому кликнули в реплике, тоже можно взять в повторение: пример — сама реплика.
      for (const x of d.dialogue) for (const t of x.tokens) if (han(t.w)) { const known = clips[audioKey(WORD_VOICE, t.w, t.py)]; put(words, `w-${t.w}`, { id: `w-${t.w}`, w: t.w, text: t.w, py: t.py, ru: t.ru, tokens: [t], day: d.id, lesson: l.n, level: tt('из диалога'), audio: known ? audioKey(WORD_VOICE, t.w, t.py) : undefined, example: { text: x.text, py: x.tokens.map((q) => q.py).join(' '), ru: x.ru, tokens: x.tokens, audio: x.audio } }); }
    }
  }
  // Чтение для строк упражнений: слова из реплик и карточек, потом весь словарь курса, потом отдельные иероглифы.
  const read = new Map(), vote = new Map(), see = (w, py) => { if (!han(w)) return; const m = vote.get(w) || vote.set(w, new Map()).get(w); m.set(py, (m.get(py) || 0) + 1); };
  for (const l of lines.values()) for (const t of l.tokens) see(t.w, t.py);
  for (const w of words.values()) see(w.w, w.py);
  for (const l of plan.lessons) for (const w of [...l.days.flatMap((d) => d.words), ...l.everyday]) if (!vote.has(w.w)) see(w.w, w.py);
  for (const [w, m] of vote) read.set(w, [...m].sort((a, b) => b[1] - a[1])[0][0]);
  const annotate = (text) => {
    if (!han(text)) return null; const out = [];
    for (const run of text.split(/___/)) { const t = segment(run, (w) => read.has(w)).map((w) => ({ w, py: read.get(w) || '' })), known = t.every((x) => x.py); if (known) try { out.push(...withSyllables(t, t.map((x) => x.w).join(''))); continue; } catch { /* ниже: без чтения */ } out.push(...t); }
    return out;
  };
  const all = plan.grammar.map((g) => ({ id: g.id, pattern: L(g.pattern), ru: L(g.ru), level: `HSK ${g.hsk}`, day: g.day, ready: points.has(g.id) }));
  // Тренажёр тонов: только то, для чего есть живой звук
  const bank = readJson(path.join(contentDir, 'tones.json'), { bases: [], pairs: [], minimal: [] });
  if (own) localize(bank.minimal, readJson(path.join(dir, 'tones.json'), {}), missing);
  for (const b of bank.bases) for (const t of [1, 2, 3, 4]) { const key = audioKey(SYLLABLE_VOICE, b + t, b + t); if (clips[key]) drills.set(`t-${b}${t}`, { id: `t-${b}${t}`, set: 'single', syl: [`${b}${t}`], py: mark(b + t), tones: [t], audio: key, base: b }); }
  for (const p of bank.pairs) { const key = audioKey(WORD_VOICE, p.w, p.py); if (clips[key]) drills.set(`p-${p.w}`, { id: `p-${p.w}`, set: 'pair', w: p.w, py: p.py, syl: p.syl, tones: p.syl.map((s) => Number(s.at(-1))), audio: key }); }
  for (const [i, m] of bank.minimal.entries()) for (const [k, x] of m.entries()) { const key = audioKey(WORD_VOICE, x.w, x.py), other = m.filter((_, j) => j !== k).filter((o) => clips[audioKey(WORD_VOICE, o.w, o.py)]); if (clips[key] && other.length) drills.set(`m-${i}-${k}`, { id: `m-${i}-${k}`, set: 'minimal', ...x, audio: key, others: other.map((o) => ({ ...o, audio: audioKey(WORD_VOICE, o.w, o.py) })) }); }
  return { course, days, words, lines, points, allPoints: all, drills, clips, voices: index.voices, annotate, missing, intro: (own && readJson(path.join(dir, 'intro.json'), null)) || readJson(path.join(contentDir, 'intro.json'), null) };
}
