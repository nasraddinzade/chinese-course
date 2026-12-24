// Содержимое курса для движка: уроки, слова, конструкции, тоны, и какой звук к какой фразе относится.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pinyin } from 'pinyin-pro';
import { localize } from './localize.mjs';
import { syllables, phraseSyllables, segment, spoken, mark, han } from './pinyin.mjs';

/** Голоса: у каждого героя свой, у эпизодических людей по полу и по кругу. */
const VOICE = { 'Эмин': 'zm_010', 'тётя Ли': 'zf_024', 'Лю Фан': 'zf_001', 'Ван Лэй': 'zm_020', 'Чэнь Сяомин': 'zm_031', 'мастер Чжао': 'zm_045' };
const EXTRA = { m: ['zm_056', 'zm_061'], f: ['zf_042', 'zf_078'] };
export const NARRATOR = 'zf_001', HERO_VOICE = 'zm_010', WORD_VOICE = 'yue', SYLLABLE_VOICE = 'chen';
const voiceOf = (l) => VOICE[l.who] || EXTRA[l.sex][[...l.who].reduce((a, c) => a + c.codePointAt(0), 0) % 2];

export const audioKey = (voice, text, py) => crypto.createHash('sha1').update(`${voice}|${text}|${String(py).toLowerCase().replace(/\s+/g, ' ').trim()}`).digest('hex').slice(0, 16);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

/**
 * Иероглифы внутри объяснений ученику не прочитать. Каждое слово превращаем в пометку ⟦слово|чтение⟧, а экран показывает чтение
 * (или сам знак, если ученик его уже выучил). Чисто китайские поля — реплики, варианты, слова — не трогаем: у них есть разметка.
 */
const PURE = new Set(['text', 'w', 'accept', 'zh', 'py', 'items', 'id', 'url', 'audio', 'part', 'c', 'wrong', 'right', 'syl', 'say_', 'who_zh', 'parts', 'like']), LATIN = /AI Agent|Agent|AI|APP|API|OK|QR|bug|K(?![a-z])/g;
export const plainReading = (s) => String(s).replace(/⟦[^|⟧]*\|([^⟧]*)⟧(?=(⟦)?)/g, (m, py, next) => py + (next ? ' ' : ''));
const SPOKEN = { 啊: 'a', 谁: 'shéi', 哦: 'o', 了: 'le', 吗: 'ma', 吧: 'ba', 呢: 'ne', 得: 'de', 的: 'de' }, LATIN_MARK = { '，': ', ', '。': '.', '？': '?', '！': '!', '、': ', ', '；': '; ', '：': ': ' };
/** Чтение слова одной строкой; имена и города с большой буквы, как в словаре. */
const joined = (t) => { const s = (t.syl || []).map((x) => x.py).join(''); return t.py && t.py[0] !== t.py[0].toLowerCase() ? s[0].toUpperCase() + s.slice(1) : s; };
export function markReadings(root, annotate) {
  const done = new WeakSet(), isMixed = (s) => /\p{L}/u.test(s.replace(/\p{Script=Han}+/gu, '').replace(LATIN, ''));
  const mark1 = (s, near) => s.replace(/\p{Script=Han}+/gu, (run) => { const own = near.get(run); if (own) return own.map((t) => `⟦${t.w}|${t.py}⟧`).join(''); return (annotate(run) || [{ w: run }]).map((t) => { const local = near.get(t.w); return local ? local.map((x) => `⟦${x.w}|${x.py}⟧`).join('') : `⟦${t.w}|${SPOKEN[t.w] || (t.syl?.length ? joined(t) : pinyin(t.w, { toneSandhi: false }).replace(/ /g, ''))}⟧`; }).join(''); }).replace(/[，。？！、；：]/g, (p) => LATIN_MARK[p]).replace(/([,;:]) +/g, '$1 ').replace(/ (?=[»”)]|$)/g, '');
  (function walk(o, near) {
    if (!o || typeof o !== 'object' || done.has(o)) return; done.add(o);
    if (Array.isArray(o)) { o.forEach((x, i) => { if (typeof x === 'string') { if (han(x) && !x.includes('⟦') && isMixed(x)) o[i] = mark1(x, near); } else walk(x, near); }); return; }
    // Рядом с репликой её же чтения вернее словарных: 得 здесь de, а не děi
    const toks = [o, o.note, o.note?.example, ...(o.examples || [])].flatMap((x) => (Array.isArray(x?.tokens) ? x.tokens : [])).filter((t) => t.syl?.length), here = toks.length ? new Map([...near, ...toks.map((t) => [t.w, [{ w: t.w, py: joined(t) }]])]) : near;
    for (const k of Object.keys(o)) { const v = o[k]; if (PURE.has(k)) { if (typeof v === 'object' && k !== 'items' && k !== 'syl') walk(v, here); continue; } if (typeof v === 'string') { if (han(v) && !v.includes('⟦') && (isMixed(v) || ['title', 'pattern', 'literal'].includes(k))) o[k] = mark1(v, here); } else walk(v, here); }
  })(root, new Map());
  return root;
}

const NUMERAL = /^[零一二三四五六七八九十百千万两半]{2,}$/;
/**
 * Готовит уроки подряд, глазами ученика: ни одно слово не встречается в примере раньше, чем его объяснили.
 *   day.extra       — слова из разговора, которых нет в «Словах дня»: показываются следом за ними;
 *   real.words      — новые слова фраз «В жизни»: показываются перед фразами;
 *   real.*.tokens   — слова этих фраз со значениями.
 * Возвращает адреса слов, для которых объяснения нет: их быть не должно.
 */
export function prepareCourse(lessons, plan, { notes = {}, life = { words: [], names: [], split: {} } } = {}) {
  const vocab = new Set([...plan.lessons.flatMap((l) => [...l.days.flatMap((d) => d.words.map((w) => w.w)), ...l.everyday.map((w) => w.w)]), ...life.words.map((w) => w.w)]), names = new Set(life.names), own = new Map(life.words.map((w) => [w.w, w])), taught = new Set(), gloss = new Map(), lost = [];
  for (const l of lessons) for (const d of l.days) { for (const x of d.dialogue) for (const t of x.tokens) if (han(t.w)) vocab.add(t.w); for (const w of [...d.listen, ...d.words]) vocab.add(w.w); }
  const has = (w) => vocab.has(w) && !life.split[w], isNew = (w) => han(w) && !taught.has(w) && !names.has(w) && !NUMERAL.test(w);
  for (const l of lessons) {
    withNotes(l, notes);
    l.days.forEach((d, i) => {
      for (const w of d.words) { taught.add(w.w); if (!gloss.has(w.w)) gloss.set(w.w, w.ru); }
      d.extra = []; for (const x of d.dialogue) for (const t of x.tokens) { if (isNew(t.w)) { taught.add(t.w); d.extra.push({ w: t.w, py: t.py, ru: t.ru }); } if (!gloss.has(t.w)) gloss.set(t.w, t.ru); }
      if (i) return; l.real.words = [];
      for (const h of [...l.real.hear, l.real.save]) {
        h.tokens = (tokensOf(h.text, h.py, has) || []).map((t) => { if (isNew(t.w)) { const w = own.get(t.w); taught.add(t.w); if (w) { l.real.words.push({ ...w }); gloss.set(t.w, w.ru); } else lost.push(`урок ${l.n}: ${t.w} в «${h.text}»`); } return { ...t, ...(gloss.has(t.w) ? { ru: gloss.get(t.w) } : {}) }; });
        const n = (notes[`${l.n}.life`] || []).find((x) => x.text === h.text); if (n) h.note = structuredClone(n);
      }
    });
  }
  return { vocab, lost };
}

/** Приклеивает к репликам разборы «почему так сказано» (line-notes.json). Связь по тексту реплики: поправили реплику — старый разбор к ней не пристанет. */
export function withNotes(l, notes) { for (const d of l.days) for (const n of notes[d.id] || []) { const x = d.dialogue.find((q) => q.text === n.text); if (x) x.note = structuredClone(n); } return l; }

/** Всё, что в уроке звучит: { x: объект фразы, text, py, voice, kind, where }. Один список и для озвучки, и для приложения. */
export function* utterances(l) {
  const out = (where, x, voice, kind = 'phrase') => ({ where, x, text: x.text ?? x.w, py: x.py ?? x.tokens.map((t) => t.py).join(' '), voice, kind });
  for (const d of l.days) {
    for (const [i, x] of d.dialogue.entries()) { yield out(`${d.id} dialogue.${i}`, x, voiceOf(x)); if (x.note?.example) yield out(`${d.id} dialogue.${i}.note`, x.note.example, NARRATOR); }
    for (const [i, w] of d.listen.entries()) yield out(`${d.id} listen.${i}`, w, WORD_VOICE, 'word');
    for (const [i, w] of d.words.entries()) { yield out(`${d.id} words.${i}`, w, WORD_VOICE, 'word'); yield out(`${d.id} words.${i}.example`, w.example, NARRATOR); }
    for (const [i, w] of (d.extra || []).entries()) yield out(`${d.id} extra.${i}`, w, WORD_VOICE, 'word');
    for (const [i, g] of d.grammar.entries()) { for (const [k, e] of g.examples.entries()) yield out(`${d.id} grammar.${i}.examples.${k}`, e, NARRATOR); if (g.exercise?.say) yield out(`${d.id} grammar.${i}.exercise`, g.exercise.say, NARRATOR); }
    for (const [i, e] of d.exercises.entries()) {
      if (e.say) yield out(`${d.id} exercises.${i}.say`, e.say, 'zm_020');
      if (e.type === 'translate') yield out(`${d.id} exercises.${i}.answer`, (e.model ??= { text: e.answer, py: e.py, ru: e.ru }), HERO_VOICE);
      if (e.type === 'react') for (const [k, o] of e.options.entries()) yield out(`${d.id} exercises.${i}.options.${k}`, o, HERO_VOICE);
    }
  }
  for (const [i, w] of (l.real.words || []).entries()) yield out(`урок ${l.n} words.${i}`, w, WORD_VOICE, 'word');
  for (const [i, h] of l.real.hear.entries()) { const v = i % 2 ? 'zf_042' : 'zm_056'; yield { ...out(`урок ${l.n} hear.${i}`, h, v), py: h.py }; if (h.note?.example) yield out(`урок ${l.n} hear.${i}.note`, h.note.example, NARRATOR); }
  yield out(`урок ${l.n} save`, l.real.save, HERO_VOICE); if (l.real.save.note?.example) yield out(`урок ${l.n} save.note`, l.real.save.note.example, NARRATOR);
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
  const notes = readJson(path.join(contentDir, 'line-notes.json'), {}), noteDict = own ? readJson(path.join(dir, 'notes.json'), {}) : null;
  const days = new Map(), words = new Map(), lines = new Map(), points = new Map(), drills = new Map(), course = [];
  const files = new Map(plan.lessons.map((p) => [p.n, readJson(path.join(contentDir, 'lessons', `${String(p.n).padStart(2, '0')}.json`), null)]).filter(([, l]) => l)), life = readJson(path.join(contentDir, 'life-words.json'), undefined), lifeDict = own ? readJson(path.join(dir, 'life-words.json'), {}) : null;
  // Значение слова могло прийти из прошлого урока, поэтому словари всех уроков нужны сразу; свой урок главнее
  const lessonDict = new Map(own ? [...files.keys()].map((n) => [n, readJson(path.join(dir, `${String(n).padStart(2, '0')}.json`), {})]) : []), anyDict = Object.assign({}, ...lessonDict.values());
  const { vocab } = prepareCourse([...files.values()], plan, { notes, life }), put = (map, id, v) => { if (!map.has(id)) map.set(id, v); };
  for (const p of plan.lessons) {
    const l = files.get(p.n) || null;
    course.push({ n: p.n, level: `HSK ${p.hsk}`, title: L(p.title), topic: p.topic, can: L(p.real.can), ready: !!l, days: p.days.map((d) => ({ id: d.id, title: L(d.title) })) });
    if (!l) continue;
    for (const u of utterances(l)) {
      const key = audioKey(u.voice, u.text, u.py); if (clips[key]) u.x.audio = key;
      const t = u.x.tokens || (u.kind === 'word' ? [{ w: u.text, py: u.py }] : tokensOf(u.text, u.py, (w) => vocab.has(w))); if (t) u.x.tokens = withSyllables(t, u.text);
      u.x.text ??= u.text;
    }
    for (const x of l.real.screen) x.tokens = withSyllables(tokensOf(x.text, x.py, (w) => vocab.has(w)) || [], x.text);
    // Голос выбран по русскому имени выше, поэтому перевод только теперь
    if (own) localize(l, { ...anyDict, ...lessonDict.get(p.n), ...noteDict, ...lifeDict, ...planDict }, missing);
    for (const d of l.days) {
      const day = { ...d, lesson: l.n, level: `HSK ${l.hsk}`, lessonTitle: l.title, real: l.real, know: l.know };
      day.words = d.words.map((w) => ({ ...w, level: w.hsk ? `HSK ${w.hsk}` : tt('для жизни') })); days.set(d.id, day);
      for (const w of day.words) words.set(w.id, { ...w, day: d.id, lesson: l.n });
      for (const x of d.dialogue) lines.set(x.id, { ...x, day: d.id, lesson: l.n });
      for (const g of d.grammar) points.set(g.id, { ...g, day: d.id, lesson: l.n, level: `HSK ${g.hsk}` });
      if (d === l.days[0]) for (const w of l.real.words) put(words, `w-${w.w}`, { id: `w-${w.w}`, ...w, day: d.id, lesson: l.n, level: tt('для жизни') });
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
  // Имена и названия с большой буквы везде, если хоть где-то размечены как имя. Дни недели пишем с маленькой.
  const cap = new Set([...vote].filter(([w, m]) => !/^(周|星期)[一二三四五六日天]$/.test(w) && [...m.keys()].some((x) => x && x[0] !== x[0].toLowerCase())).map(([w]) => w));
  const casing = (t) => { if (t?.w && t.py && han(t.w)) { const f = cap.has(t.w) ? t.py[0].toUpperCase() : t.py[0].toLowerCase(); t.py = f + t.py.slice(1); } };
  const annotate = (text) => { const r = tokensFor(text); r?.forEach(casing); return r; };
  { const seen = new WeakSet(); (function walk(o) { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); if (Array.isArray(o.tokens)) o.tokens.forEach(casing); if (o.w) casing(o); for (const x of o instanceof Map ? o.values() : Object.values(o)) walk(x); })([days, words, lines, points, course]); }
  function tokensFor(text) {
    if (!han(text)) return null; const out = [];
    for (const run of text.split(/___/)) { const t = segment(run, (w) => read.has(w)).map((w) => ({ w, py: read.get(w) || '' })), known = t.every((x) => x.py); if (known) try { out.push(...withSyllables(t, t.map((x) => x.w).join(''))); continue; } catch { /* ниже: без чтения */ } out.push(...t); }
    return out;
  };
  for (const m of [days, words, lines, points]) for (const v of m.values()) markReadings(v, annotate);
  markReadings(course, annotate);
  const all = plan.grammar.map((g) => ({ id: g.id, pattern: L(g.pattern), ru: L(g.ru), level: `HSK ${g.hsk}`, day: g.day, ready: points.has(g.id) })); markReadings(all, annotate);
  // Тренажёр тонов: только то, для чего есть живой звук
  const bank = readJson(path.join(contentDir, 'tones.json'), { bases: [], pairs: [], minimal: [] });
  if (own) localize(bank.minimal, readJson(path.join(dir, 'tones.json'), {}), missing);
  for (const b of bank.bases) for (const t of [1, 2, 3, 4]) { const key = audioKey(SYLLABLE_VOICE, b + t, b + t); if (clips[key]) drills.set(`t-${b}${t}`, { id: `t-${b}${t}`, set: 'single', syl: [`${b}${t}`], py: mark(b + t), tones: [t], audio: key, base: b }); }
  for (const p of bank.pairs) { const key = audioKey(WORD_VOICE, p.w, p.py); if (clips[key]) drills.set(`p-${p.w}`, { id: `p-${p.w}`, set: 'pair', w: p.w, py: p.py, syl: p.syl, tones: p.syl.map((s) => Number(s.at(-1))), audio: key }); }
  for (const [i, m] of bank.minimal.entries()) for (const [k, x] of m.entries()) { const key = audioKey(WORD_VOICE, x.w, x.py), other = m.filter((_, j) => j !== k).filter((o) => clips[audioKey(WORD_VOICE, o.w, o.py)]); if (clips[key] && other.length) drills.set(`m-${i}-${k}`, { id: `m-${i}-${k}`, set: 'minimal', ...x, audio: key, others: other.map((o) => ({ ...o, audio: audioKey(WORD_VOICE, o.w, o.py) })) }); }
  // Иероглифы: знак, его части, подсказка, знакомые слова и настоящая фраза, где он встретился
  const signs = new Map(), bySound = new Map(Object.entries(clips).map(([k, c]) => [c.text, k])), signList = readJson(path.join(contentDir, 'signs.json'), { signs: [] }).signs;
  if (own) localize(signList, readJson(path.join(dir, 'signs.json'), {}), missing);
  for (const s of signList) {
    const own1 = audioKey(WORD_VOICE, s.c, s.py), inWords = [...words.values()].filter((w) => w.w.includes(s.c) && w.w !== s.c && [...w.w].length <= 3).sort((a, b) => a.lesson - b.lesson || a.w.length - b.w.length).slice(0, 3).map((w) => ({ w: w.w, text: w.w, py: w.py, ru: w.ru, tokens: w.tokens, audio: w.audio }));
    const line = [...lines.values()].filter((l) => l.text.includes(s.c)).sort((a, b) => a.lesson - b.lesson || a.text.length - b.text.length).find((l) => [...l.text].length >= 4);
    signs.set(`s-${s.c}`, { id: `s-${s.c}`, ...s, text: s.c, tokens: annotate(s.c), audio: clips[own1] ? own1 : bySound.get(s.c), words: inWords, line: line && { text: line.text, ru: line.ru, tokens: line.tokens, audio: line.audio } });
  }
  return { course, days, words, lines, points, signs, allPoints: all, drills, clips, voices: index.voices, annotate, missing, intro: (own && readJson(path.join(dir, 'intro.json'), null)) || readJson(path.join(contentDir, 'intro.json'), null) };
}
