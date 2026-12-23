// Автопроверки одного дня урока. Ничего не исправляют: каждое расхождение — { level, where, what }.
//   error  — брать нельзя;  review — должен посмотреть человек;  info — к сведению.
// where начинается с пути в JSON (dialogue.3), чтобы правку можно было попросить точечно.

import { han, segment, pinyinIssues, phraseSyllables } from '../pinyin.mjs';

export const LATIN_OK = ['AI', 'Agent', 'AI Agent', 'APP', 'API', 'bug', 'OK'];
const TYPES = ['choice', 'gap', 'order', 'match', 'listen', 'react', 'translate'];
const NORTH = /[哪这那]儿|一点儿|有点儿/;

/** Все фразы дня с пиньинем и адресом. */
export function phrases(d) {
  const out = [], add = (where, x) => x?.text !== undefined && out.push({ where, text: x.text, py: x.py });
  (d.dialogue || []).forEach((l, i) => out.push({ where: `dialogue.${i}`, text: l.text, py: (l.tokens || []).map((t) => t.py).join(' ') }));
  (d.listen || []).forEach((w, i) => add(`listen.${i}`, { text: w.w, py: w.py }));
  (d.grammar || []).forEach((g, i) => (g.examples || []).forEach((e, k) => add(`grammar.${i}.examples.${k}`, e)));
  (d.words || []).forEach((w, i) => { add(`words.${i}`, { text: w.w, py: w.py }); add(`words.${i}.example`, w.example); });
  (d.exercises || []).forEach((e, i) => { add(`exercises.${i}.say`, e.say); if (e.type === 'react') (e.options || []).forEach((o, k) => add(`exercises.${i}.options.${k}`, o)); });
  return out;
}

export function checkExercise(e, where) {
  const bad = [], opts = (e.options || []).map((o) => (typeof o === 'string' ? o : o.text));
  if (!TYPES.includes(e.type)) return [`неизвестный тип ${e.type}`];
  if (['choice', 'gap', 'listen', 'react'].includes(e.type)) {
    if (opts.length < 3 || opts.length > 5) bad.push(`вариантов ${opts.length}, нужно 3–5`);
    if (new Set(opts).size !== opts.length) bad.push('варианты повторяются');
    if (!opts.includes(e.answer)) bad.push(`ответа «${e.answer}» нет среди вариантов`);
  }
  if (e.type === 'gap' && (String(e.text).match(/___/g) || []).length !== 1) bad.push('в тексте должен быть один пропуск ___');
  if (['listen', 'react'].includes(e.type) && !e.say?.text) bad.push('нет фразы say');
  if (e.type === 'order') {
    if ((e.items || []).length < 3) bad.push('меньше трёх частей');
    if ([...han((e.items || []).join(''))].sort().join('') !== [...han(e.answer)].sort().join('')) bad.push(`ответ не собирается из частей: ${(e.items || []).join(' ')} → ${e.answer}`);
  }
  if (e.type === 'match') {
    const p = e.pairs || []; if (p.length < 4 || p.length > 6) bad.push(`пар ${p.length}, нужно 4–6`);
    if (new Set(p.map((x) => x.zh)).size !== p.length || new Set(p.map((x) => x.ru)).size !== p.length) bad.push('пары повторяются');
  }
  if (e.type === 'translate' && (!e.ru || !han(e.answer))) bad.push('нет фразы или ответа');
  return bad.map((b) => `${b}${where ? '' : ''}`);
}

/**
 * day — содержимое дня; spec: { words: [{w}], everyday: [{w}], points: [{id}], known: Set (всё пройденное, без новых слов дня), names, kit: [фразы], hero }.
 */
export function checkDay(day, spec, { second, official = new Map() } = {}) {
  const issues = [], add = (level, where, what) => issues.push({ level, where, what });
  const dlg = day.dialogue || [], hero = spec.hero;
  // 1. Форма диалога
  if (dlg.length < 8 || dlg.length > 16) add('error', 'dialogue', `реплик ${dlg.length}, нужно 8–16`);
  const who = new Set(dlg.map((l) => l.who)); if (who.size < 2 || who.size > 4) add('error', 'dialogue', `говорящих ${who.size}, нужно 2–4`);
  const mine = dlg.filter((l) => l.who === hero).length; if (dlg.length && (mine / dlg.length < 0.3 || mine / dlg.length > 0.65)) add('error', 'dialogue', `у героя ${mine} реплик из ${dlg.length}, нужна примерно половина`);
  for (const w of who) if (!spec.cast[w] && !(day.people || []).some((p) => p.who === w && /^[mf]$/.test(p.sex))) add('error', 'people', `не указан пол эпизодического героя «${w}»`);
  // 2. Слова: герой говорит только пройденным, собеседники — не больше трёх незнакомых на реплику
  const fresh = new Set([...spec.words, ...spec.everyday].map((w) => w.w)), names = new Set(spec.names);
  // Счётное слово из самой конструкции (一杯 + напиток) ученик узнаёт вместе с ней
  const taught = new Set(spec.points.flatMap((p) => String(p.pattern).match(/\p{Script=Han}+/gu) || []).flatMap((w) => [w, ...w]));
  const has = (w) => spec.known.has(w) || fresh.has(w) || names.has(w) || taught.has(w), latin = [...spec.known, ...fresh].filter((w) => /[A-Za-z]/.test(w)),
    kit = [...spec.kit, ...spec.kit.flatMap((k) => k.split('，')), ...latin].map((k) => k.replace(/[。？！，]+$/u, '')).sort((a, b) => b.length - a.length);
  const okWord = (w) => has(w) || (w.length > 1 && [...w].every((c) => has(c)));
  const listen = new Set((day.listen || []).map((w) => w.w));
  const strange = (text) => { let t = String(text); for (const k of kit) t = t.replaceAll(k, '|'); return segment(t, (w) => has(w) || listen.has(w)).filter((w) => !okWord(w)); };
  const covered = (w) => listen.has(w) || [...listen].some((x) => x.includes(w));
  const said = [];
  dlg.forEach((l, i) => {
    const w = `dialogue.${i}`, max = l.who === hero ? 16 : 20;
    if (!l.ru?.trim()) add('error', w, 'нет перевода');
    if (han(l.text).length > max) add('error', w, `длинная реплика: ${han(l.text).length} иероглифов, предел ${max}`);
    if (han((l.tokens || []).map((t) => t.w).join('')) !== han(l.text)) add('error', w, `tokens не складываются в реплику: ${(l.tokens || []).map((t) => t.w).join('|')} / ${l.text}`);
    if ((l.tokens || []).some((t) => !t.ru)) add('error', w, `у слова нет значения: ${l.tokens.filter((t) => !t.ru).map((t) => t.w).join(' ')}`);
    // Герой может повторить за собеседником слово, которое только что услышал: так и учатся.
    const s = [...new Set(strange(l.text))].filter((x) => l.who !== hero || !(listen.has(x) && said.some((t) => t.includes(x))));
    if (l.who !== hero) said.push(l.text);
    if (l.who === hero) { if (s.length) add('error', w, `герой ещё не знает: ${s.join(' ')}`); } else {
      const un = s.filter((x) => !covered(x)); if (un.length) add('error', w, `незнакомые слова не внесены в listen: ${un.join(' ')}`);
      if (s.length > 4) add('error', w, `незнакомых слов ${s.length} (${s.join(' ')}), предел 4`);
    }
  });
  // 3. Вид фраз
  for (const p of phrases(day)) {
    if (/[,.!?;:]/.test(p.text)) add('error', p.where, `европейская пунктуация: ${p.text}`);
    if (/\d/.test(p.text)) add('error', p.where, `цифры вместо иероглифов: ${p.text}`);
    const latin = (p.text.match(/[A-Za-z]+/g) || []).filter((x) => !LATIN_OK.includes(x)); if (latin.length) add('error', p.where, `латиница: ${latin.join(' ')}`);
    if (NORTH.test(p.text) && !fresh.has(p.text) && ![...fresh].some((w) => NORTH.test(w) && p.text.includes(w))) add('error', p.where, `северная форма, в Ханчжоу 哪里, 这里, 那里, 一点: ${p.text}`);
  }
  issues.push(...pinyinIssues(phrases(day), { second, official }));
  // 4. Слова дня
  const spoken = dlg.map((l) => l.text).join('|'), got = new Map((day.words || []).map((w, i) => [w.w, { ...w, i }])), silent = [];
  for (const w of [...spec.words, ...spec.everyday]) {
    const x = got.get(w.w); if (!x) { add('error', 'words', `нет карточки слова «${w.w}»`); continue; }
    for (const f of ['pos', 'ru']) if (!x[f]) add('error', `words.${x.i}`, `«${w.w}»: пусто поле ${f}`);
    if (!x.example?.text || !x.example?.ru) add('error', `words.${x.i}`, `«${w.w}»: нет примера`); else {
      if (!x.example.text.includes(w.w)) add('error', `words.${x.i}.example`, `в примере нет слова «${w.w}»: ${x.example.text}`);
      const s = strange(x.example.text); if (s.length) add('error', `words.${x.i}.example`, `в примере непройденное: ${s.join(' ')}`);
    }
    if (!spoken.includes(w.w)) silent.push(w.w);
  }
  for (const w of got.keys()) if (!fresh.has(w)) add('error', `words.${got.get(w).i}`, `лишнее слово «${w}»`);
  if (silent.length) add(silent.length > (spec.words.length + spec.everyday.length) * 0.35 ? 'error' : 'info', 'words', `не звучат в диалоге: ${silent.join(' ')}`);
  // 5. Грамматика есть в диалоге
  for (const p of spec.points) if (!(day.grammar || []).some((g) => g.id === p.id)) add('error', 'grammar', `нет конструкции ${p.id} ${p.pattern}`);
  (day.grammar || []).forEach((g, i) => {
    const w = `grammar.${i}`, hit = (g.lines || []).filter((l) => l.part && dlg[l.n]?.text.includes(l.part));
    if (!spec.points.some((p) => p.id === g.id)) add('error', w, `лишняя конструкция ${g.id}`);
    if (hit.length < (g.lines || []).length) add('error', `${w}.lines`, `фрагмент не найден в реплике: ${g.lines.filter((l) => !dlg[l.n]?.text.includes(l.part)).map((l) => `${l.n} «${l.part}»`).join(', ')}`);
    if (!hit.length) add('error', w, `«${g.id}» нет ни в одной реплике`); else if (hit.length < 2) add('info', w, `${g.id} звучит в диалоге один раз`);
    if ((g.explain || '').length < 60) add('error', w, 'слишком короткое объяснение');
    const n = (g.examples || []).length; if (n < 3 || n > 5) add('error', w, `примеров ${n}, нужно 3–5`);
    (g.examples || []).forEach((e, k) => { const s = strange(e.text); if (s.length) add('error', `${w}.examples.${k}`, `непройденное: ${s.join(' ')} в «${e.text}»`); });
    if (!g.mistakes?.length) add('error', w, 'нет частых ошибок');
    (g.mistakes || []).forEach((m, k) => { if (han(m.wrong) === han(m.right)) add('error', `${w}.mistakes.${k}`, `«неверно» и «верно» совпадают: ${m.wrong}`); });
    if (!g.exercise) add('error', w, 'нет мини-упражнения'); else checkExercise(g.exercise).forEach((b) => add('error', `${w}.exercise`, b));
  });
  // 6. Упражнения
  const ex = day.exercises || [], types = new Set(ex.map((e) => e.type));
  if (ex.length < 8) add('error', 'exercises', `упражнений ${ex.length}, нужно не меньше 8`);
  for (const t of TYPES) if (!types.has(t)) add('error', 'exercises', `нет упражнения типа ${t}`);
  ex.forEach((e, i) => {
    checkExercise(e).forEach((b) => add('error', `exercises.${i}`, b));
    const text = [e.text, e.answer, ...(e.options || []).map((o) => o.text ?? o), ...(e.pairs || []).map((p) => p.zh)].filter((x) => /\p{Script=Han}/u.test(x || '')).join('|');
    const s = [...new Set(strange(text))]; if (s.length) add('error', `exercises.${i}`, `непройденное: ${s.join(' ')}`);
    // Слово из listen засчитывается, только если оно прозвучало в диалоге этого или прошлого дня: сам список ученику не показан
    if (e.say) { const u = strange(e.say.text).concat([...listen].filter((w) => e.say.text.includes(w))).filter((x) => !spoken.includes(x) && !spec.heard?.has(x) && !okWord(x)); if (u.length) add('error', `exercises.${i}.say`, `этого ещё не показывали: ${[...new Set(u)].join(' ')}`); }
  });
  return issues;
}

/** Правка по пути: applyFix(day, 'dialogue.3.ru', 'текст'). Чужие и выдуманные пути не проходят. */
export function applyFix(day, where, value) {
  const keys = String(where).split('.'), out = structuredClone(day); let o = out;
  if (!['dialogue', 'listen', 'grammar', 'words', 'exercises', 'people'].includes(keys[0])) return null;
  for (const k of keys.slice(0, -1)) { o = o?.[k]; if (o === null || typeof o !== 'object') return null; }
  const last = keys.at(-1);
  if (Array.isArray(o)) { const i = Number(last); if (!Number.isInteger(i) || i < 0 || i > o.length) return null; if (value === null) o.splice(i, 1); else o[i] = value; } else o[last] = value;
  return out;
}
export { phraseSyllables };
