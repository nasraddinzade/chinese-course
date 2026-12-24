// Китайский пакет, серверная часть. Что обязан уметь пакет, описано в docs/language-pack.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent, audioKey, WORD_VOICE, SYLLABLE_VOICE } from './content.mjs';
import { makeT } from '../../engine/i18n.mjs';
import { pythonIn } from '../../engine/paths.mjs';
import { phraseSyllables, typedSyllables, mark } from './pinyin.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), CONTENT = path.resolve(HERE, '../../content/zh'), tOf = (lang) => makeT(lang, new URL('./i18n/', import.meta.url));
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
const shuffle = (a, rnd) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export default {
  id: 'zh', title: 'Китайский', speech: 'zh-CN',
  t: tOf,
  /** lang — язык объяснений: ru, az, en. */
  load: ({ lang = 'ru', ...dirs }) => ({ ...loadContent({ contentDir: CONTENT, lang, t: tOf(lang), ...dirs }), tp: tOf(lang) }),
  /** Процесс разбора голоса: JSON-строка на вход, JSON-строка на выход. */
  analyzer: ({ dataDir }) => ({ command: pythonIn(dataDir), args: [path.join(HERE, 'py', 'worker.py')] }),
  /** Что процессу разбора нужно знать об образце. */
  reference: (content, key, audioDir) => { const c = content.clips[key]; return c && { key, path: path.join(audioDir, c.file), syl: c.syl, bounds: c.bounds, stats: content.voices[c.voice] || null }; },

  /** Диктант: сверяем буквы, тоны считаем отдельно и за них не бракуем. */
  checkTyped(line, input) {
    const want = phraseSyllables(line.text, line.tokens.map((t) => t.py).join(' ')) || [], got = typedSyllables(input);
    if (!String(input).trim()) return { empty: true, ok: false, parts: [] };
    const toned = /[1-4]|[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(input), base = (s) => s?.slice(0, -1).replace(/(.)r$/, '$1');
    if (!got) return { ok: false, unreadable: true, parts: want.map((w) => ({ want: mark(w), ok: false })) };
    // Выравнивание, чтобы один пропущенный слог не сбивал всю строку
    const n = want.length, m = got.length, D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (base(want[i - 1]) === base(got[j - 1]) ? 0 : 1));
    const parts = []; let i = n, j = m, extra = 0;
    while (i || j) {
      if (i && j && D[i][j] === D[i - 1][j - 1] + (base(want[i - 1]) === base(got[j - 1]) ? 0 : 1)) { const ok = base(want[i - 1]) === base(got[j - 1]); parts.unshift({ want: mark(want[i - 1]), got: toned ? mark(got[j - 1]) : got[j - 1].slice(0, -1), ok, tone: toned && ok ? want[i - 1].at(-1) === got[j - 1].at(-1) : null }); i--; j--; } else if (i && D[i][j] === D[i - 1][j] + 1) { parts.unshift({ want: mark(want[--i]), got: '', ok: false, tone: null }); } else { extra++; j--; }
    }
    return { ok: parts.every((p) => p.ok) && !extra, extra, parts, tones: toned ? parts.filter((p) => p.tone).length : null };
  },

  /** Тренировка тонов на слух: половина слогов, треть пар, остальное похожие слова. Сложность растёт с пройденными уроками. */
  drills(content, { n = 12, lesson = 1, rnd = Math.random, set = null, weak = [] } = {}) {
    const all = [...content.drills.values()], by = (s) => all.filter((d) => d.set === s), out = [], seen = new Set();
    const share = set ? { [set]: n } : lesson < 2 ? { single: n } : lesson < 4 ? { single: Math.ceil(n * 0.6), pair: Math.floor(n * 0.4) } : { single: Math.ceil(n * 0.3), pair: Math.ceil(n * 0.4), minimal: n };
    for (const w of weak) { const d = content.drills.get(w); if (d && (!set || d.set === set) && out.length < n / 3) { out.push(d); seen.add(d.id); } }
    for (const [s, k] of Object.entries(share)) { const pool = shuffle(by(s), rnd); for (let i = 0; i < k && out.length < n && pool.length;) { const d = pool.pop(); if (!seen.has(d.id)) { out.push(d); seen.add(d.id); i++; } } }
    return shuffle(out, rnd).map((d) => this.drillCard(content, d, rnd));
  },
  /** Вводная часть: тексты из content/zh/intro.json, живой звук и вопросы на слух, от двух вариантов к четырём. */
  intro(content, { rnd = Math.random } = {}) {
    if (!content.intro) return null; const src = structuredClone(content.intro);
    const spare = (w) => Object.keys(content.clips).find((k) => content.clips[k].text === w && content.clips[k].human); // тот же звук, но пиньинь записан с пробелом
    const word = (x) => { const k = audioKey(WORD_VOICE, x.w, x.py); return { text: x.w, ...x, audio: content.clips[k] ? k : spare(x.w), tokens: content.annotate(x.w) }; }, syl = (s) => { const k = audioKey(SYLLABLE_VOICE, s, s); return { syl: s, py: mark(s), t: Number(s.at(-1)), audio: content.clips[k] ? k : undefined }; };
    src.word = word(src.word); src.pair = src.pair.map(word); src.light.words = src.light.words.map(word); src.sample = { ...word(src.sample), text: src.sample.text, tokens: content.annotate(src.sample.text) };
    src.tones = src.tones.map((t) => ({ ...t, ...syl(t.syl) }));
    for (const g of src.letters) for (const r of g.rows) r.ex = r.ex.syl ? syl(r.ex.syl) : word(r.ex);
    // В первых вопросах только записи, которые уверенно узнали обе модели
    const clean = [...content.drills.values()].filter((d) => d.set === 'single' && !content.clips[d.audio]?.miss?.length);
    for (const r of src.rounds) {
      const seen = new Set(); r.cards = shuffle(Array.from({ length: r.n }, (_, i) => r.tones[i % r.tones.length]), rnd).map((t) => { const pool = clean.filter((d) => d.tones[0] === t && !seen.has(d.base)), d = pick(pool.length ? pool : clean.filter((x) => x.tones[0] === t), rnd); if (!d) return null; seen.add(d.base); const c = this.drillCard(content, d, rnd); return { ...c, prompt: r.title, options: c.options.filter((o) => r.tones.includes(o.tones[0])) }; }).filter(Boolean);
    }
    return src;
  },
  /** Черты знака для показа и рисования: из пакета hanzi-writer-data. */
  strokes(c) { const f = path.join(HERE, '../../node_modules/hanzi-writer-data', `${c}.json`); return /^\p{Script=Han}$/u.test(c) && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; },
  /** Следующие n невыученных знаков по порядку курса и вопросы к ним. */
  signLesson(content, learned, { n = 5, rnd = Math.random } = {}) {
    const all = [...content.signs.values()], batch = all.filter((s) => !learned.has(s.id)).slice(0, n); if (!batch.length) return { batch: [], questions: [] };
    const ask = (mode) => shuffle(batch, rnd).map((s) => this.signCard(content, s, mode, { rnd, pool: [...batch, ...all.filter((x) => learned.has(x.id))] }));
    return { batch, questions: [...ask('look'), ...ask('hear'), ...ask('find').filter((q) => q.line)] };
  },
  /** Вопрос о знаке: look — что значит, hear — какой знак звучит (среди похожих), find — найти в настоящей фразе, draw — нарисовать по памяти. */
  signCard(content, s, mode, { rnd = Math.random, pool = [...content.signs.values()] } = {}) {
    const others = shuffle(pool.filter((x) => x.c !== s.c && x.ru !== s.ru && x.py !== s.py), rnd), spare = shuffle([...content.signs.values()].filter((x) => x.c !== s.c && x.ru !== s.ru && x.py !== s.py && !others.includes(x)), rnd), card = { ref: s.id, mode, sign: s };
    if (mode === 'look') return { ...card, options: shuffle([s, ...[...others, ...spare].slice(0, 3)], rnd).map((x) => ({ value: x.c, label: x.ru })), answer: s.c };
    if (mode === 'hear') return { ...card, options: shuffle([...new Set([s.c, ...s.like.slice(0, 2), ...[...others, ...spare].slice(0, 3).map((x) => x.c)])].slice(0, 4), rnd).map((c) => ({ value: c, glyph: c })), answer: s.c };
    if (mode === 'find') return { ...card, line: s.line || null, answer: s.c };
    return card;
  },
  signReview(content, s, box, rnd = Math.random) { return this.signCard(content, s, ['look', 'hear', 'draw', 'look'][box % 4], { rnd }); },
  /** Можно ли прочитать слово по выученным знакам: иначе в повторении спрашиваем на слух, а не по иероглифу. */
  readable: (w, learned) => (w.match(/\p{Script=Han}/gu) || []).every((c) => learned.has(`s-${c}`)),
  drillCard(content, d, rnd = Math.random) {
    const t_ = content.tp || ((s) => s), NAMES = { 1: t_('1 ровный'), 2: t_('2 вверх'), 3: t_('3 низкий'), 4: t_('4 вниз'), 5: t_('лёгкий') }, card = { ref: d.id, set: d.set, audio: d.audio, py: d.py, w: d.w || null, ru: d.ru || null };
    if (d.set === 'single') return { ...card, why: content.intro?.tones.find((x) => x.t === d.tones[0])?.how, prompt: t_('Какой это тон?'), options: [1, 2, 3, 4].map((t) => { const o = content.drills.get(`t-${d.base}${t}`); return { value: String(t), tones: [t], label: o?.py || mark(d.base + t), note: NAMES[t], audio: o?.audio }; }), answer: String(d.tones[0]) };
    if (d.set === 'pair') {
      const own = d.tones.join('-'), near = [1, 2, 3, 4].flatMap((a) => [1, 2, 3, 4, 5].map((b) => [a, b])).filter(([a, b]) => !(a === 3 && b === 3) && (a === d.tones[0]) !== (b === d.tones[1])), wrong = shuffle(near, rnd).slice(0, 3);
      return { ...card, prompt: t_('Какие здесь тоны?'), options: shuffle([d.tones, ...wrong], rnd).map((t) => ({ value: t.join('-'), tones: t, label: d.syl.map((s, i) => mark(s.slice(0, -1) + t[i])).join(' ') })), answer: own };
    }
    return { ...card, prompt: t_('Какое слово вы услышали?'), options: shuffle([d, ...d.others.slice(0, 3)], rnd).map((o) => ({ value: o.w, label: o.w, sub: o.py, note: o.ru, audio: o.audio })), answer: d.w };
  },
  pick,
};
