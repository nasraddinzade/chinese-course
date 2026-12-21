// Опыт, уровни и серия дней. Перенесено из bookreader-helper и отвязано от книг.
import { dayOf } from './db.mjs';

export const TITLES = [[1, 'Новичок'], [3, 'Путник'], [5, 'Собеседник'], [8, 'Свой на рынке'], [12, 'Знаток переулков'], [17, 'Душа компании'], [25, 'Почти местный']];
export const xpForLevel = (n) => 75 * (n - 1) * n;
export function levelInfo(xp) {
  let level = 1; while (xp >= xpForLevel(level + 1)) level++;
  const from = xpForLevel(level), to = xpForLevel(level + 1);
  return { level, title: [...TITLES].reverse().find(([l]) => level >= l)[1], xp, from, to, progress: (xp - from) / (to - from) };
}
/** Сколько дней подряд до сегодня или вчера были занятия: сегодня ещё не занимались — серия держится со вчера. */
export function streak(days, now = new Date()) {
  const set = new Set(days), d = new Date(now); if (!set.has(dayOf(d))) d.setDate(d.getDate() - 1);
  let n = 0; while (set.has(dayOf(d))) { n++; d.setDate(d.getDate() - 1); }
  return { days: n, today: set.has(dayOf(now)) };
}
export function gameStore(db) {
  const ins = db.prepare('INSERT INTO events (at, day, kind, points, data) VALUES (?, ?, ?, ?, ?)');
  return {
    add: (kind, points, data = {}, day = dayOf()) => ins.run(new Date().toISOString(), day, kind, Math.max(0, Math.round(points)), JSON.stringify(data)),
    summary: () => ({
      ...levelInfo(db.prepare('SELECT COALESCE(SUM(points), 0) AS x FROM events').get().x),
      today: db.prepare('SELECT COALESCE(SUM(points), 0) AS x FROM events WHERE day = ?').get(dayOf()).x,
      streak: streak(db.prepare('SELECT DISTINCT day FROM events ORDER BY day DESC LIMIT 500').all().map((r) => r.day)),
      calendar: db.prepare('SELECT day, SUM(points) AS points FROM events GROUP BY day ORDER BY day DESC LIMIT 84').all(),
    }),
  };
}
