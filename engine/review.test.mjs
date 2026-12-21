import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, addDays, dayOf, getSettings, setSettings } from './db.mjs';
import { nextState, planReview, mix, reviewStore, STEPS } from './review.mjs';
import { levelInfo, streak, gameStore } from './game.mjs';

const T = '2026-12-21';
test('даты: переход через месяц и год', () => { assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2026-03-01', -1), '2026-02-28'); assert.equal(dayOf(new Date(2026, 11, 21, 0, 5)), T); });
test('промежутки растут, забытое возвращается завтра', () => {
  let s = { box: 0 }; const gaps = [];
  for (let i = 0; i < 9; i++) { s = nextState(s, true, T); gaps.push(s.due); }
  assert.deepEqual(gaps.slice(0, 4), [1, 2, 4, 8].map((n) => addDays(T, n))); assert.equal(s.box, STEPS.length - 1);
  assert.deepEqual(nextState({ box: 6 }, false, T), { box: 1, due: addDays(T, 1) });
});
test('после пропуска гора раскладывается, ничего не теряется', () => {
  const due = Array.from({ length: 137 }, (_, i) => ({ id: i, kind: 'w', box: i % 7, due: addDays(T, -(i % 14)) }));
  const { today, moved } = planReview(due, T, 40);
  assert.equal(today.length, 40); assert.equal(today.length + moved.length, 137);
  assert.equal(new Set([...today.map((x) => x.id), ...moved.map((x) => x.id)]).size, 137);
  const perDay = Object.values(Object.groupBy(moved, (m) => m.due)).map((a) => a.length);
  assert.ok(Math.max(...perDay) <= 20); assert.ok(moved.every((m) => m.due > T));
  assert.ok(Math.max(...today.map((x) => x.box)) <= Math.min(...due.filter((d) => moved.some((m) => m.id === d.id)).map((d) => d.box)), 'первыми идут слабые');
});
test('виды чередуются и ни один элемент не пропадает', () => {
  const l = [...Array(20)].map((_, i) => ({ id: i, kind: 'word' })).concat([...Array(5)].map((_, i) => ({ id: 100 + i, kind: 'line' })));
  const m = mix(l); assert.equal(m.length, 25); assert.equal(new Set(m.map((x) => x.id)).size, 25);
  const at = m.flatMap((x, i) => (x.kind === 'line' ? [i] : [])); assert.ok(at[0] < 8 && at.at(-1) > 15, String(at));
  assert.deepEqual(mix([]), []);
});
test('хранилище: добавление не сбрасывает, повторный верный ответ за день не продвигает', () => {
  const db = openDb(':memory:'), r = reviewStore(db, 'zh');
  assert.equal(r.add([{ kind: 'word', ref: 'a' }, { kind: 'word', ref: 'b' }], T), 2);
  assert.equal(r.dueCount(T), 0, 'сегодня выучил — повторять завтра');
  const t2 = addDays(T, 1); assert.equal(r.dueCount(t2), 2);
  assert.equal(r.answer('word', 'a', true, t2).box, 1);
  assert.equal(r.answer('word', 'a', true, t2).box, 1);
  assert.equal(r.answer('word', 'a', false, t2).due, addDays(t2, 1));
  assert.equal(r.add([{ kind: 'word', ref: 'a' }], t2), 0);
  assert.equal(r.queue(t2, 10).items.length, 1);
  assert.equal(r.answer('word', 'нет такого', true, t2), null);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM answers').get().n, 4);
});
test('настройки: чужие ключи и неверные типы не проходят', () => {
  const db = openDb(':memory:'); assert.equal(setSettings(db, { minutes: 30, minutes2: 1, speed: 'быстро' }).minutes, 30);
  assert.equal(getSettings(db).speed, 1); assert.equal('minutes2' in getSettings(db), false);
});
test('уровни и серия', () => {
  assert.equal(levelInfo(0).level, 1); assert.equal(levelInfo(150).level, 2); assert.equal(levelInfo(149).level, 1);
  const now = new Date(2026, 11, 21, 12);
  assert.deepEqual(streak(['2026-12-20', '2026-12-19'], now), { days: 2, today: false });
  assert.deepEqual(streak(['2026-12-21', '2026-12-20', '2026-12-18'], now), { days: 2, today: true });
  assert.deepEqual(streak(['2026-12-19'], now), { days: 0, today: false });
  const g = gameStore(openDb(':memory:')); g.add('x', 10); g.add('x', 5); assert.equal(g.summary().xp, 15); assert.equal(g.summary().streak.days, 1);
});
