// Повторение: растущие промежутки и защита от горы после пропуска.
import { addDays } from './db.mjs';

/** Через сколько дней вернётся элемент после n-го верного ответа подряд. */
export const STEPS = [0, 1, 2, 4, 8, 16, 32, 64, 120];
export const LEARNED_BOX = 5; // пережило промежуток в 8 дней

export function nextState({ box }, ok, today) {
  if (!ok) return { box: Math.min(box, 1) ? 1 : 0, due: addDays(today, 1) }; // забытое — завтра и с начала
  const b = Math.min(box + 1, STEPS.length - 1);
  return { box: b, due: addDays(today, STEPS[b]) };
}

/**
 * Что повторять сегодня. Просроченного больше предела — остаток раскладывается по следующим дням, не больше предела в день.
 * Первыми идут те, что забываются быстрее (маленький box), потом самые просроченные.
 * Возвращает { today: [...], moved: [{ id, due }] }.
 */
export function planReview(due, today, cap) {
  const sorted = [...due].sort((a, b) => a.box - b.box || a.due.localeCompare(b.due) || a.id - b.id);
  const now = sorted.slice(0, cap), rest = sorted.slice(cap);
  // Запас на то, что в следующие дни придёт своё: переносим по половине предела в день.
  const per = Math.max(5, Math.floor(cap / 2));
  return { today: now, moved: rest.map((x, i) => ({ id: x.id, due: addDays(today, 1 + Math.floor(i / per)) })) };
}

/** Чередует виды, чтобы не шли подряд сорок слов. */
export function mix(items) {
  const by = new Map(); for (const i of items) by.set(i.kind, [...(by.get(i.kind) || []), i]);
  const lists = [...by.values()].sort((a, b) => b.length - a.length), total = items.length, out = [];
  const credit = lists.map(() => 0);
  while (out.length < total) { lists.forEach((l, i) => { credit[i] += l.length ? l.length / total : -Infinity; }); let k = 0; credit.forEach((c, i) => { if (lists[i].length && (!lists[k].length || c > credit[k])) k = i; }); out.push(lists[k].shift()); credit[k] -= 1; }
  return out;
}

export function reviewStore(db, pack) {
  const q = {
    add: db.prepare('INSERT OR IGNORE INTO items (pack, kind, ref, lesson, due, added) VALUES (?, ?, ?, ?, ?, ?)'),
    get: db.prepare('SELECT * FROM items WHERE pack = ? AND kind = ? AND ref = ?'),
    due: db.prepare('SELECT * FROM items WHERE pack = ? AND due <= ?'),
    set: db.prepare('UPDATE items SET box = ?, due = ?, last = ?, right_n = right_n + ?, wrong_n = wrong_n + ? WHERE id = ?'),
    move: db.prepare('UPDATE items SET due = ? WHERE id = ?'),
    log: db.prepare('INSERT INTO answers (at, day, pack, kind, ref, ok, data) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    all: db.prepare('SELECT * FROM items WHERE pack = ? ORDER BY added, id'),
    del: db.prepare('DELETE FROM items WHERE pack = ? AND kind = ? AND ref = ?'),
  };
  return {
    all: () => q.all.all(pack),
    get: (kind, ref) => q.get.get(pack, kind, ref) || null,
    /** Добавить в повторение; уже добавленное не сбрасывается. Первый показ — завтра. */
    add: (list, today) => db.transaction(() => list.reduce((n, x) => n + q.add.run(pack, x.kind, x.ref, x.lesson ?? null, x.due || addDays(today, 1), today).changes, 0))(),
    remove: (kind, ref) => q.del.run(pack, kind, ref).changes,
    dueCount: (today) => q.due.all(pack, today).length,
    /** Очередь на сегодня; лишнее просроченное сразу разъезжается по следующим дням. */
    queue: (today, cap) => { const r = planReview(q.due.all(pack, today), today, cap); db.transaction(() => r.moved.forEach((m) => q.move.run(m.due, m.id)))(); return { items: mix(r.today), moved: r.moved.length }; },
    /** Второй ответ за день на тот же элемент не продвигает его: память проверяется в разные дни. */
    answer: (kind, ref, ok, today, data = {}) => db.transaction(() => {
      q.log.run(new Date().toISOString(), today, pack, kind, ref, ok ? 1 : 0, JSON.stringify(data));
      const x = q.get.get(pack, kind, ref); if (!x) return null;
      if (ok && x.last === today) return x;
      const s = nextState(x, ok, today); q.set.run(s.box, s.due, today, ok ? 1 : 0, ok ? 0 : 1, x.id);
      return { ...x, ...s, last: today };
    })(),
  };
}
