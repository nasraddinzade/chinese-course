// Карточки повторения из содержимого курса. Режим зависит от ступени: одно и то же каждый раз спрашивается по-разному.

const shuffle = (a, rnd) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** Все строки упражнения с разметкой пакета: { строка: слова }. Экрану не нужно знать язык, чтобы показать чтение. */
export function enrich(e, content) {
  const all = [e.text, e.answer, e.right, e.wrong, ...(e.items || []), ...(e.accept || []), ...(e.options || []).map((o) => o.text ?? o), ...(e.pairs || []).map((p) => p.zh), ...(e.mistakes || []).flatMap((m) => [m.right, m.wrong])];
  const rich = {}; for (const s of all) if (typeof s === 'string' && !(s in rich) && !s.includes('⟦')) { const t = content.annotate(s); if (t) rich[s] = t; }
  return { ...e, rich };
}

/** Вопросы по конструкции: своё упражнение, «как правильно» из частых ошибок и смысл примеров. */
export function pointQuestions(g, others, rnd = Math.random, t = (s, v) => (v ? s.replace('{s}', v.s) : s)) {
  const out = []; if (g.exercise) out.push(g.exercise);
  for (const m of g.mistakes || []) out.push({ type: 'choice', prompt: t('Как правильно?'), options: shuffle([m.right, m.wrong], rnd), answer: m.right, why: m.why });
  for (const e of g.examples || []) {
    const wrong = shuffle([...new Set([...(g.examples || []), ...others.flatMap((o) => o.examples || [])].map((x) => x.text))].filter((t) => t !== e.text), rnd).slice(0, 2);
    if (wrong.length === 2) out.push({ type: 'choice', prompt: t('Как сказать: «{s}»', { s: e.ru }), options: shuffle([e.text, ...wrong], rnd), answer: e.text, why: g.pattern });
  }
  return out;
}

/** Элемент очереди → карточка для экрана. Содержимое исчезло из курса — null, такой элемент пропускаем. */
export function buildCard(item, content, pack, rnd = Math.random, learned = null) {
  const base = { kind: item.kind, ref: item.ref, box: item.box, isNew: !item.last };
  if (item.kind === 'word') { const w = content.words.get(item.ref); return w ? { ...base, mode: (item.box % 3 === 2 && learned && pack.readable && !pack.readable(w.w, learned)) ? (w.audio ? 'hear' : 'say') : w.audio || item.box % 3 ? ['hear', 'say', 'read'][item.box % 3] : 'read', // сначала на слух, знаки в последнюю очередь
      word: w } : null; }
  if (item.kind === 'line') { const l = content.lines.get(item.ref); return l ? { ...base, mode: l.audio && item.box % 2 === 0 ? 'hear' : 'say', line: l } : null; }
  if (item.kind === 'point') {
    const g = content.points.get(item.ref); if (!g) return null;
    const q = pointQuestions(g, [...content.points.values()].filter((x) => x.id !== g.id && x.lesson <= g.lesson).slice(-6), rnd, content.t);
    return q.length ? { ...base, mode: 'question', point: { id: g.id, title: g.title, pattern: g.pattern, explain: g.explain }, question: enrich(q[(item.right_n + item.wrong_n) % q.length], content) } : null;
  }
  if (item.kind === 'sign') { const s = content.signs?.get(item.ref); return s ? { ...base, mode: 'sign', sign: pack.signReview(content, s, item.box, rnd) } : null; }
  if (item.kind === 'drill') { const d = content.drills.get(item.ref); return d ? { ...base, mode: 'drill', drill: pack.drillCard(content, d, rnd) } : null; }
  return null;
}

/** Диктант по дню: короткие реплики, к каждой три похожих по длине варианта. */
export function dictation(day, content, n = 5, rnd = Math.random) {
  const size = (l) => l.text.length, ok = day.dialogue.filter((l) => l.audio && size(l) >= 4), sorted = [...ok].sort((a, b) => size(a) - size(b)).slice(0, Math.max(n, Math.ceil(ok.length * 0.7)));
  const pool = [...content.lines.values()].filter((l) => l.lesson <= day.lesson);
  return shuffle(sorted, rnd).slice(0, n).map((l, i) => {
    const near = [...new Map(pool.filter((x) => x.text !== l.text && x.ru !== l.ru).map((x) => [x.text, x])).values()].sort((a, b) => Math.abs(size(a) - size(l)) - Math.abs(size(b) - size(l))).slice(0, 8), wrong = shuffle(near, rnd).slice(0, 3);
    return { id: l.id, audio: l.audio, line: l, mode: ['meaning', 'script', 'type'][i % 3], options: shuffle([l, ...wrong], rnd).map((x) => ({ id: x.id, text: x.text, ru: x.ru, tokens: x.tokens })) };
  });
}

/** Фразы для повторения вслух: сначала реплики героя, их ученик скажет сам. */
export const shadowLines = (day, n = 6) => { const has = day.dialogue.filter((l) => l.audio), own = has.filter((l) => l.hero && l.text.length >= 3), rest = has.filter((l) => !l.hero && l.text.length >= 3).sort((a, b) => a.text.length - b.text.length); return [...own, ...rest].slice(0, n).sort((a, b) => day.dialogue.indexOf(a) - day.dialogue.indexOf(b)); };
