// Занятие: что входит, где остановились, что засчитать. Место хранится в базе после каждого шага.
import { dayOf } from './db.mjs';
import { shadowLines } from './cards.mjs';

export const DAY_STEPS = ['dialogue', 'words', 'grammar', 'exercises', 'shadow', 'listen', 'life'];
const MINUTES = { intro: 10, signs: 7, review: 8, drill: 4, dialogue: 8, words: 4, grammar: 7, exercises: 5, shadow: 6, listen: 5, life: 2, summary: 1 };
const XP = { dialogue: 15, words: 10, grammar: 15, exercises: 15, shadow: 20, listen: 15, life: 5 };

/** Состав занятия. backlog — сколько повторений накопилось: после большого пропуска новое не даём, сначала возвращаем старое. */
export function planSession({ backlog, cap, minutes, next, last, dayDone = {}, intro = false, signs = false }) {
  const held = !!next && backlog > cap * 1.5, day = held ? last : next || last, steps = [];
  if (intro) steps.push({ kind: 'intro' }); // в первый раз сначала объясняем, тренировка внутри объяснения
  if (backlog) steps.push({ kind: 'review' });
  if (!intro) steps.push({ kind: 'drill' });
  const main = !day ? [] : held || !next ? ['shadow', 'listen'] : DAY_STEPS.filter((k) => !dayDone[k]);
  // Знаки письма: после упражнений, пока голова отдыхает от грамматики. В день возврата долгов новых не даём.
  for (const kind of main) { if (signs && !held && kind === 'shadow') steps.push({ kind: 'signs' }); steps.push({ kind, day }); }
  steps.push({ kind: 'summary' });
  let total = steps.reduce((a, s) => a + MINUTES[s.kind], 0);
  // Времени мало — уходит то, что само вернётся завтра. Новый материал дня не режем.
  for (const k of ['drill']) if (total > minutes + 6) { const i = steps.findIndex((s) => s.kind === k); if (i >= 0) { total -= MINUTES[k]; steps.splice(i, 1); } }
  return { held, day: day || null, minutes: total, steps: steps.map((s, i) => ({ id: `${i}-${s.kind}`, minutes: MINUTES[s.kind], ...s })) };
}

export function sessionStore({ db, pack, content, review, game, settings, introDone = () => {} }) {
  const q = {
    open: db.prepare('SELECT * FROM sessions WHERE pack = ? AND finished IS NULL ORDER BY id DESC LIMIT 1'), get: db.prepare('SELECT * FROM sessions WHERE id = ? AND pack = ?'),
    ins: db.prepare('INSERT INTO sessions (pack, day, started, plan) VALUES (?, ?, ?, ?)'), save: db.prepare('UPDATE sessions SET at = ?, results = ?, seconds = seconds + ? WHERE id = ?'),
    end: db.prepare('UPDATE sessions SET finished = ? WHERE id = ?'), today: db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE pack = ? AND day = ? AND finished IS NOT NULL'),
    day: db.prepare('SELECT * FROM day_progress WHERE pack = ? AND day_id = ?'), days: db.prepare('SELECT * FROM day_progress WHERE pack = ?'),
    putDay: db.prepare('INSERT INTO day_progress (pack, day_id, steps, started, done) VALUES (?, ?, ?, ?, ?) ON CONFLICT(pack, day_id) DO UPDATE SET steps = excluded.steps, done = COALESCE(day_progress.done, excluded.done)'),
  };
  const row = (s) => s && { id: s.id, day: s.day, started: s.started, finished: s.finished, at: s.at, seconds: s.seconds, results: JSON.parse(s.results), ...JSON.parse(s.plan) };
  const dayState = (id) => { const d = q.day.get(pack.id, id); return { steps: d ? JSON.parse(d.steps) : {}, done: d?.done || null }; };
  const ids = () => [...content().days.keys()], nextDay = () => ids().find((id) => !dayState(id).done) || null, lastDay = () => ids().filter((id) => dayState(id).done).at(-1) || null;
  /** Урок знаков пройден: они уходят в повторение и начинают появляться в текстах. */
  const learnSigns = (list) => { const refs = (Array.isArray(list) ? list : []).filter((x) => content().signs?.has(x) && !review.get('sign', x)).slice(0, 10); if (refs.length && review.add(refs.map((ref) => ({ kind: 'sign', ref })), dayOf())) game.add('signs', 15, { n: refs.length }); return refs.length; };
  const signsLeft = () => { const all = content().signs; return !!pack.signLesson && !!all?.size && [...all.keys()].some((id) => !review.get('sign', id)); };
  const needIntro = () => !!pack.intro && !settings().intro;
  /** Незаконченное занятие. Если вводной части в нём нет, а она ещё не пройдена и урок не начат, она встаёт вперёд. */
  const current = () => {
    const raw = q.open.get(pack.id); if (!raw) return undefined; const s = row(raw);
    if (!needIntro() || s.at > 0 || s.steps.some((x) => x.kind === 'intro') || Object.values(s.results).some((r) => r.done)) return s;
    const { steps, minutes, ...p } = JSON.parse(raw.plan), rest = steps.filter((x) => x.kind !== 'drill'), all = [{ id: 'start-intro', kind: 'intro', minutes: MINUTES.intro }, ...rest];
    db.prepare('UPDATE sessions SET plan = ? WHERE id = ?').run(JSON.stringify({ ...p, minutes: all.reduce((a, x) => a + x.minutes, 0), steps: all }), s.id);
    return row(q.get.get(s.id, pack.id));
  };
  const plan = () => { const next = nextDay(); return planSession({ backlog: review.dueCount(dayOf()), cap: settings().reviewCap, minutes: settings().minutes, next, last: lastDay(), intro: needIntro(), signs: signsLeft(), dayDone: next ? dayState(next).steps : {} }); };

  /** Шаг дня пройден: отметить и положить выученное в повторение. Повторный вызов ничего не удваивает. */
  function completeStep(dayId, kind, today = dayOf()) {
    const day = content().days.get(dayId); if (!day || !DAY_STEPS.includes(kind)) return null;
    return db.transaction(() => {
      const st = dayState(dayId); if (st.steps[kind]) return { ...st, xp: 0, added: 0 };
      st.steps[kind] = today; let added = 0, xp = XP[kind];
      if (kind === 'words') added = review.add(day.words.map((w) => ({ kind: 'word', ref: w.id, lesson: day.lesson })), today);
      if (kind === 'grammar') added = review.add(day.grammar.map((g) => ({ kind: 'point', ref: g.id, lesson: day.lesson })), today);
      if (kind === 'shadow') added = review.add(shadowLines(day, 4).map((l) => ({ kind: 'line', ref: l.id, lesson: day.lesson })), today);
      game.add(`step:${kind}`, xp, { day: dayId }, today);
      if (!st.done && DAY_STEPS.every((k) => st.steps[k])) { st.done = today; game.add('day', 30, { day: dayId }, today); xp += 30; }
      q.putDay.run(pack.id, dayId, JSON.stringify(st.steps), today, st.done);
      return { ...st, xp, added };
    })();
  }
  return {
    dayState, completeStep, nextDay, lastDay, plan,
    allDays: () => new Map(q.days.all(pack.id).map((d) => [d.day_id, { steps: JSON.parse(d.steps), done: d.done }])),
    finishedToday: () => q.today.get(pack.id, dayOf()).n,
    current,
    learnSigns,
    /** Незаконченное занятие продолжается, сколько бы дней ни прошло; новое создаётся, только если такого нет. */
    start(today = dayOf()) { const open = current(); if (open) return open; const id = q.ins.run(pack.id, today, new Date().toISOString(), JSON.stringify(plan())).lastInsertRowid; return row(q.get.get(id, pack.id)); },
    /** Сохранить место: at — номер шага, result — что внутри шага (позиция, ответы). done — шаг закончен. */
    save(id, { at, step, result, done, seconds = 0 }) {
      const s = row(q.get.get(id, pack.id)); if (!s || s.finished) return null;
      const st = s.steps.find((x) => x.id === step); if (step && !st) return null;
      if (st) s.results[step] = { ...s.results[step], ...result, ...(done ? { done: true } : {}) };
      const gain = done && st?.day && DAY_STEPS.includes(st.kind) ? completeStep(st.day, st.kind) : null;
      if (done && st?.kind === 'intro' && !settings().intro) { introDone(); game.add('intro', 15); }
      if (done && st?.kind === 'signs') learnSigns(result?.learned);
      const pos = Math.min(Math.max(0, Number.isInteger(at) ? at : s.at), s.steps.length - 1);
      q.save.run(pos, JSON.stringify(s.results), Math.min(1800, Math.max(0, Math.round(seconds) || 0)), id);
      return { ...row(q.get.get(id, pack.id)), gain };
    },
    finish(id) {
      const s = row(q.get.get(id, pack.id)); if (!s) return null; if (s.finished) return s;
      db.transaction(() => { q.end.run(new Date().toISOString(), id); game.add('session', 20, { id }); })();
      return row(q.get.get(id, pack.id));
    },
  };
}
