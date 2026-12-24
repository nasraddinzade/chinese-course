// Не спрашивать о том, чего ещё не показывали. Идём по курсу в том порядке, в каком его видит ученик:
// диалог → слова → грамматика → упражнения → «В жизни». В каждом задании все иероглифы должны быть из уже виденных слов.
// Список listen сам по себе не считается: на экране его нет, ученик видит слово только в реплике.
import { han } from '../pinyin.mjs';

/** Куски текста, которых нет среди виденных слов. Разбиение выбирается так, чтобы незнакомого было как можно меньше. */
export function unknownParts(text, seen) {
  const out = [];
  for (const run of String(text).match(/\p{Script=Han}+/gu) || []) {
    const n = run.length, best = Array(n + 1).fill(null); best[0] = [0, []];
    for (let i = 0; i < n; i++) { const [cost, bad] = best[i], put = (j, c) => { const v = [cost + c, c ? [...bad, i] : bad]; if (!best[j] || v[0] < best[j][0]) best[j] = v; }; for (let j = i + 1; j <= Math.min(n, i + 6); j++) if (seen.has(run.slice(i, j))) put(j, 0); put(i + 1, 1); }
    let part = '', last = -2; for (const i of best[n][1]) { if (i !== last + 1 && part) { out.push(part); part = ''; } part += run[i]; last = i; } if (part) out.push(part);
  }
  return [...new Set(out)];
}
const strings = (e) => [e.say?.text, e.text, e.answer, ...(e.items || []), ...(e.pairs || []).map((p) => p.zh), ...(e.options || []).map((o) => o.text ?? o)].filter((t) => han(t || ''));

/** lessons — уроки подряд с первого. Возвращает [{ where, text, unknown }]. */
export function unseenInTasks(lessons, words = [], { notes = {}, until = null } = {}) {
  const seen = new Set(), out = [], vocab = new Set(words), learn = (text) => { for (const run of String(text).match(/\p{Script=Han}+/gu) || []) for (let i = 0; i < run.length; i++) for (let j = i + 1; j <= Math.min(run.length, i + 6); j++) if (vocab.has(run.slice(i, j))) seen.add(run.slice(i, j)); };
  for (const l of lessons) for (const d of l.days) {
    const check = (where, text) => { const unknown = unknownParts(text, seen); if (unknown.length) out.push({ where: `${d.id} ${where}`, text, unknown }); };
    for (const x of d.dialogue) for (const t of x.tokens) if (han(t.w)) { seen.add(han(t.w)); vocab.add(han(t.w)); }
    for (const w of d.words) { seen.add(w.w); vocab.add(w.w); }
    if (d.id === until) return seen; // что ученик видел к разбору фраз этого дня
    (notes[d.id] || []).forEach((n, i) => n.example && check(`notes.${i}.example`, n.example.text));
    d.words.forEach((w, i) => check(`words.${i}.example`, w.example.text));
    // Слова из самой конструкции (杯 в «一杯 + напиток») объясняются прямо здесь
    for (const g of d.grammar) for (const w of String(g.pattern).match(/\p{Script=Han}+/gu) || []) { seen.add(w); for (const c of w) seen.add(c); }
    d.grammar.forEach((g, i) => { g.examples.forEach((e, k) => check(`grammar.${i}.examples.${k}`, e.text)); g.mistakes.forEach((m, k) => check(`grammar.${i}.mistakes.${k}`, m.right)); for (const t of strings(g.exercise)) check(`grammar.${i}.exercise`, t); });
    d.exercises.forEach((e, i) => { for (const t of new Set(strings(e))) check(`exercises.${i}`, t); });
    for (const w of l.real.words || []) { seen.add(w.w); vocab.add(w.w); }
    for (const h of [...l.real.hear, l.real.save, ...l.real.screen]) learn(h.text);
  }
  return out;
}
