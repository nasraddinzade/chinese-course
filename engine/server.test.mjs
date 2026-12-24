// Движок целиком на игрушечном пакете: ничего китайского, но занятие, повторение и голос работают.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createServer } from './server.mjs';
import { planSession, DAY_STEPS } from './session.mjs';
import { addDays, dayOf } from './db.mjs';
import { createAnalyzer } from './analyzer.mjs';

const KEY = 'a'.repeat(16);
function toyPack() {
  const day = (id, n) => ({ id, lesson: n, lessonTitle: 'Урок', title: id, scene: 's', dialogue: Array.from({ length: 8 }, (_, i) => ({ id: `${id}-d${i}`, who: i % 2 ? 'Б' : 'А', hero: !(i % 2), text: `фраза ${id} ${i}`, ru: `перевод ${id} ${i}`, tokens: [], audio: KEY })), listen: [], real: {}, know: [],
    words: ['а', 'б', 'в'].map((x) => ({ id: `w-${id}${x}`, w: x, ru: x, audio: KEY })), exercises: [{ id: `${id}-e1`, type: 'choice', options: ['да', 'нет', 'ну'], answer: 'да' }],
    grammar: [{ id: `g-${id}`, title: 'g', lines: [{ n: 0, part: 'фраза' }], examples: [1, 2, 3].map((k) => ({ text: `п${id}${k}`, ru: `р${k}` })), mistakes: [{ right: 'так', wrong: 'сяк' }], exercise: { type: 'choice', options: ['да', 'нет', 'ну'], answer: 'да' } }] });
  const days = new Map(['1.1', '1.2'].map((id) => [id, day(id, 1)])), all = [...days.values()];
  const content = { course: [{ n: 1, ready: true, title: 'Урок', days: [...days.keys()].map((id) => ({ id })) }, { n: 2, ready: false, days: [] }], days, words: new Map(all.flatMap((d) => d.words.map((w) => [w.id, { ...w, day: d.id, lesson: 1 }]))), lines: new Map(all.flatMap((d) => d.dialogue.map((l) => [l.id, { ...l, day: d.id, lesson: 1 }]))), points: new Map(all.flatMap((d) => d.grammar.map((g) => [g.id, { ...g, day: d.id, lesson: 1 }]))), allPoints: all.map((d) => ({ id: `g-${d.id}` })), drills: new Map([['d1', { id: 'd1' }]]), annotate: () => null };
  return { id: 'toy', title: 'Игрушечный', speech: 'ru', load: () => content, analyzer: () => ({}), reference: (c, k) => (k === KEY ? { key: k } : null), checkTyped: (l, s) => ({ ok: l.text === s, empty: !s.trim() }), drills: () => [{ ref: 'd1' }], drillCard: () => ({ ref: 'd1' }) };
}
async function open(t, { dbPath, voice, pack = toyPack() } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-')); fs.mkdirSync(path.join(dir, 'a'));
  const app = await createServer({ pack, dbPath: dbPath || path.join(dir, 'db.sqlite'), audioDir: path.join(dir, 'a'), voiceDir: path.join(dir, 'v'), port: 1, analyzer: voice || { ask: async () => ({ accept: true }), start() {}, status: () => ({ state: 'ready' }), stop() {} } });
  let shut = false; const close = async () => { if (!shut) { shut = true; await app.close(); } }; t.after(async () => { await close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const call = async (method, url, body, headers = {}) => { const r = await app.inject({ method, url: '/api' + url, payload: body, headers: { host: '127.0.0.1:1', ...headers } }); return { code: r.statusCode, ...(Array.isArray(r.json()) ? { list: r.json() } : r.json()) }; };
  return { app, call, dir, close, db: path.join(dir, 'db.sqlite') };
}
const run = async (call, s, from = s.at) => { for (let i = from; i < s.steps.length - 1; i++) await call('POST', `/session/${s.id}`, { step: s.steps[i].id, done: true, at: i + 1 }); };

test('состав занятия: первый день, долг, конец курса, короткое время', () => {
  const kinds = (o) => planSession({ backlog: 0, cap: 40, minutes: 45, next: '1.1', last: null, ...o }).steps.map((s) => s.kind);
  assert.deepEqual(kinds({}), ['drill', ...DAY_STEPS, 'summary']);
  assert.equal(kinds({ backlog: 10 })[0], 'review');
  const held = planSession({ backlog: 61, cap: 40, minutes: 45, next: '1.2', last: '1.1' }); assert.equal(held.held, true); assert.deepEqual(held.steps.map((s) => s.kind), ['review', 'drill', 'shadow', 'listen', 'summary']); assert.equal(held.steps[2].day, '1.1');
  assert.deepEqual(kinds({ next: null, last: '1.2' }), ['drill', 'shadow', 'listen', 'summary']);
  assert.ok(!kinds({ minutes: 30 }).includes('drill')); assert.deepEqual(kinds({ dayDone: { dialogue: 1, words: 1 } }).slice(0, 2), ['drill', 'grammar']);
});
test('занятие от начала до конца: день пройден, слова в повторении, опыт и серия выросли', async (t) => {
  const { call } = await open(t); let s = await call('POST', '/session');
  await run(call, s); const f = await call('POST', `/session/${s.id}/finish`);
  assert.ok(f.finished); assert.equal(f.progress.days.done, 1); assert.equal(f.progress.words.met, 3); assert.equal(f.progress.points.met, 1); assert.equal(f.progress.lines.met, 4); assert.equal(f.progress.game.streak.days, 1); assert.equal(f.progress.ahead[1].n, 8);
  const xp = f.progress.game.xp; assert.equal((await call('POST', `/session/${s.id}/finish`)).progress.game.xp, xp, 'повторный финиш не удваивает опыт');
  s = await call('GET', '/state'); assert.ok(!s.session); assert.equal(s.plan.steps.find((x) => x.day).day, '1.2'); assert.equal(s.finishedToday, 1);
});
test('обрыв посреди урока: после перезапуска сервера то же место', async (t) => {
  const a = await open(t), s = await a.call('POST', '/session'); await a.call('POST', `/session/${s.id}`, { step: s.steps[0].id, done: true, at: 1 }); await a.call('POST', `/session/${s.id}`, { step: s.steps[1].id, result: { open: true }, seconds: 90 }); await a.close();
  const b = await open(t, { dbPath: a.db }), r = await b.call('POST', '/session');
  assert.equal(r.id, s.id); assert.equal(r.at, 1); assert.deepEqual(r.results[s.steps[1].id], { open: true }); assert.equal(r.seconds, 90); await b.close();
});
test('повторение: ответ записан, забытое завтра, после недели пропуска гора разложена', async (t) => {
  const { call, db } = await open(t), s = await call('POST', '/session'); await run(call, s);
  const raw = new Database(db); const today = dayOf(); raw.prepare('UPDATE items SET due = ?').run(addDays(today, -7));
  const add = raw.prepare("INSERT INTO items (pack, kind, ref, due, added) VALUES ('toy', 'word', ?, ?, ?)"); for (let i = 0; i < 100; i++) add.run(`x${i}`, addDays(today, -3), today);
  await call('PUT', '/settings', { reviewCap: 20 });
  const r = await call('GET', '/review'); assert.equal(r.moved, 88); assert.ok(r.cards.length <= 20 && r.cards.every((c) => c.word || c.line || c.question));
  const left = raw.prepare('SELECT due, COUNT(*) n FROM items GROUP BY due').all(); assert.ok(left.filter((x) => x.due > today).every((x) => x.n <= 10)); raw.close();
  assert.equal((await call('POST', '/answer', { kind: 'word', ref: 'w-1.1а', ok: false })).item.due, addDays(today, 1));
  assert.equal((await call('POST', '/answer', { kind: 'word', ref: 'w-1.1б', ok: true })).item.box, 1);
});
test('большой долг откладывает новый урок', async (t) => {
  const { call, db } = await open(t), s = await call('POST', '/session'); await run(call, s); await call('POST', `/session/${s.id}/finish`);
  const raw = new Database(db), add = raw.prepare("INSERT INTO items (pack, kind, ref, due, added) VALUES ('toy', 'word', ?, ?, ?)"); for (let i = 0; i < 70; i++) add.run(`x${i}`, dayOf(), dayOf()); raw.close();
  assert.equal((await call('GET', '/state')).plan.held, true);
});
test('плохие запросы получают понятный отказ', async (t) => {
  const { call, app } = await open(t);
  assert.equal((await call('GET', '/state', undefined, { origin: 'http://evil.example' })).code, 403); assert.equal((await call('GET', '/state', undefined, { host: 'evil.example' })).code, 403);
  assert.equal((await call('POST', '/answer', { kind: 'word' })).code, 400); assert.equal((await call('GET', '/day/99.1')).code, 404); assert.equal((await call('POST', '/items', { kind: 'word', ref: 'нет' })).code, 404); assert.equal((await call('POST', '/session/999', {})).code, 404);
  assert.equal((await call('POST', '/day/1.1/step', { kind: '__proto__' })).code, 404); for (const url of ['/audio/../db.sqlite', '/audio/%2e%2e/db.sqlite', '/voice/..%2fdb.sqlite']) assert.ok(!(await app.inject({ url, headers: { host: '127.0.0.1' } })).body.startsWith('SQLite'), url);
});
test('голос: удачная запись остаётся, тишина и проверочная удаляются', async (t) => {
  let answer = { accept: true }; const { call, dir } = await open(t, { voice: { ask: async () => answer, start() {}, status: () => ({}), stop() {} } }), wav = Buffer.alloc(2000), h = { 'content-type': 'audio/wav' }, count = () => fs.readdirSync(path.join(dir, 'v', dayOf())).length;
  const r = await call('POST', `/voice/${KEY}`, wav, h); assert.match(r.file, /\.wav$/); assert.equal(count(), 1);
  assert.equal((await call('POST', `/voice/${KEY}?test=1`, wav, h)).file, null); answer = { error: 'Почти тишина' }; assert.equal((await call('POST', `/voice/${KEY}`, wav, h)).error, 'Почти тишина'); assert.equal(count(), 1);
  assert.equal((await call('POST', `/voice/${KEY}`, Buffer.alloc(10), h)).code, 400); assert.equal((await call('POST', `/voice/${'b'.repeat(16)}`, wav, h)).code, 404);
});
test('разбор голоса: процесс упал или его нет — ошибка, а не зависание, потом поднимается снова', async () => {
  const none = createAnalyzer({ command: 'нет-такой-программы', args: [] }); assert.match((await none.ask({})).error, /не запустился|недоступен/);
  const js = "process.stdout.write('{\"ready\":true}\\n');process.stdin.on('data',d=>{const q=JSON.parse(d);if(q.die)process.exit(3);process.stdout.write(JSON.stringify({id:q.id,ok:1})+'\\n')})";
  const a = createAnalyzer({ command: process.execPath, args: ['-e', js] }); assert.equal((await a.ask({})).ok, 1); assert.match((await a.ask({ die: 1 })).error, /остановился/); assert.equal((await a.ask({})).ok, 1); a.stop();
});

test('обнуление: без точной фразы ничего не пропадает', async (t) => {
  const { call, dir } = await open(t), s = await call('POST', '/session'); await run(call, s); const was = await call('GET', '/progress');
  for (const [scope, id, phrase] of [['course', null, ''], ['course', null, 'да'], ['course', null, 'урок 1'], ['lesson', '1', 'урок 11'], ['lesson', '1', undefined], ['day', '1.1', 'день 1.2']]) assert.equal((await call('POST', '/reset', { scope, id, phrase })).code, 400, String(phrase));
  assert.equal((await call('POST', '/reset', { scope: 'day', id: '9.9', phrase: 'день 9.9' })).code, 404); assert.equal((await call('POST', '/reset', { scope: 'lesson', id: '2', phrase: 'урок 2' })).code, 404); assert.equal((await call('GET', '/reset?scope=all')).code, 404);
  assert.deepEqual(await call('GET', '/progress'), was); assert.ok(!fs.existsSync(path.join(dir, 'backups')));
});
test('обнулить день: пропадает только он, серия цела, занятие снова начинается с него, возврат точный', async (t) => {
  const { call } = await open(t); for (let i = 0; i < 2; i++) { const s = await call('POST', '/session'); await run(call, s); await call('POST', `/session/${s.id}/finish`); }
  const was = await call('GET', '/progress'); assert.equal(was.days.done, 2); assert.equal(was.words.met, 6);
  const p = await call('GET', '/reset?scope=day&id=1.1'); assert.equal(p.phrase, 'день 1.1'); assert.deepEqual([p.lost.done, p.lost.words, p.lost.points, p.lost.lines], [1, 3, 1, 4]);
  const r = await call('POST', '/reset', { scope: 'day', id: '1.1', phrase: ' День 1,1 ' }); assert.ok(r.ok);
  const now = await call('GET', '/progress'); assert.equal(now.days.done, 1); assert.equal(now.words.met, 3); assert.equal(now.game.streak.days, 1); assert.equal(was.game.xp - now.game.xp, 125);
  assert.equal((await call('GET', '/state')).plan.steps.find((x) => x.day).day, '1.1'); assert.equal((await call('GET', '/reset?scope=day&id=1.1')).empty, true);
  assert.ok((await call('POST', '/reset/undo', { backup: r.backup })).ok); assert.deepEqual(await call('GET', '/progress'), was);
});
test('обнулить урок и весь курс: незаконченное занятие уходит, настройки остаются', async (t) => {
  const { call } = await open(t); await call('PUT', '/settings', { reviewCap: 20 }); const s = await call('POST', '/session'); await run(call, s);
  assert.equal((await call('GET', '/reset?scope=lesson&id=1')).lost.session, true);
  assert.ok((await call('POST', '/reset', { scope: 'lesson', id: '1', phrase: 'урок 1' })).ok); let st = await call('GET', '/state'); assert.equal(st.session, null); assert.equal((await call('GET', '/progress')).words.met, 0);
  await run(call, await call('POST', '/session')); assert.ok((await call('POST', '/reset', { scope: 'course', phrase: 'весь курс' })).ok);
  st = await call('GET', '/state'); const p = await call('GET', '/progress'); assert.equal(st.settings.reviewCap, 20); assert.deepEqual([p.game.xp, p.game.streak.days, p.days.done, p.words.met, p.points.met], [0, 0, 0, 0, 0]);
});
test('возврат закрыт, если после обнуления уже занимались; чужое имя файла не проходит', async (t) => {
  const { call } = await open(t); await run(call, await call('POST', '/session')); const r = await call('POST', '/reset', { scope: 'course', phrase: 'весь курс' });
  await new Promise((x) => setTimeout(x, 5)); await call('POST', '/session'); assert.equal((await call('POST', '/reset/undo', { backup: r.backup })).code, 409); assert.equal((await call('POST', '/reset/undo', { backup: '../db.sqlite' })).code, 404);
});

test('введение: первым шагом, один раз, встаёт и в уже начатое занятие', async (t) => {
  assert.deepEqual(planSession({ backlog: 0, cap: 40, minutes: 45, next: '1.1', last: null, intro: true }).steps.slice(0, 2).map((s) => s.kind), ['intro', 'dialogue']);
  const a = await open(t), s = await a.call('POST', '/session'); assert.equal(s.steps[0].kind, 'drill'); await a.close();
  const pack = { ...toyPack(), intro: () => ({ hi: 1 }) }, b = await open(t, { dbPath: a.db, pack }), r = await b.call('POST', '/session');
  assert.equal(r.id, s.id); assert.deepEqual(r.steps.slice(0, 2).map((x) => x.kind), ['intro', 'dialogue']); assert.equal((await b.call('GET', '/intro')).hi, 1); assert.equal((await b.call('POST', '/session')).steps.length, r.steps.length, 'не встаёт дважды');
  assert.equal((await b.call('POST', `/session/${r.id}`, { step: r.steps[0].id, result: { pos: 3 } })).results[r.steps[0].id].pos, 3);
  await b.call('POST', `/session/${r.id}`, { step: r.steps[0].id, done: true, at: 1 }); assert.equal((await b.call('GET', '/settings')).intro, true); await run(b.call, r, 1); await b.call('POST', `/session/${r.id}/finish`);
  assert.ok(!(await b.call('GET', '/state')).plan.steps.some((x) => x.kind === 'intro')); await b.close();
});
test('середину урока введение не прерывает', async (t) => {
  const a = await open(t), s = await a.call('POST', '/session'); await a.call('POST', `/session/${s.id}`, { step: s.steps[0].id, done: true, at: 1 }); await a.close();
  const b = await open(t, { dbPath: a.db, pack: { ...toyPack(), intro: () => ({}) } }); assert.ok(!(await b.call('POST', '/session')).steps.some((x) => x.kind === 'intro')); await b.close();
});

test('язык: содержимое и сообщения переключаются, прогресс общий, чужой язык не проходит', async (t) => {
  const pack = { ...toyPack(), load: ({ lang }) => { const c = toyPack().load(); for (const d of c.days.values()) d.title = `${lang}:${d.id}`; return c; } }, { call } = await open(t, { pack });
  await run(call, await call('POST', '/session')); const was = await call('GET', '/progress');
  assert.equal((await call('GET', '/day/1.1')).title, 'ru:1.1'); assert.match((await call('GET', '/day/9.9')).error, /не готов/); assert.equal((await call('GET', '/reset?scope=lesson&id=1')).phrase, 'урок 1');
  assert.equal((await call('PUT', '/settings', { lang: 'az' })).lang, 'az'); assert.equal((await call('GET', '/day/1.1')).title, 'az:1.1'); assert.match((await call('GET', '/day/9.9')).error, /hazır deyil/); assert.deepEqual(await call('GET', '/progress'), was);
  assert.equal((await call('GET', '/reset?scope=lesson&id=1')).phrase, 'dərs 1'); assert.equal((await call('POST', '/reset', { scope: 'lesson', id: '1', phrase: 'урок 1' })).code, 400);
  await call('PUT', '/settings', { lang: 'en' }); assert.equal((await call('POST', '/reset', { scope: 'lesson', id: '1', phrase: 'Lesson 1' })).ok, true);
  for (const lang of ['de', '', 5, '__proto__']) assert.equal((await call('PUT', '/settings', { lang })).lang, 'en');
});

test('знаки письма: урок стоит в занятии, выученное попадает в повторение один раз и видно экрану', async (t) => {
  const pack = toyPack(), content = pack.load(), ids = ['s1', 's2', 's3'], signs = new Map(ids.map((id) => [id, { id, c: id }])); pack.load = () => ({ ...content, signs });
  pack.signLesson = (c, learned, { n }) => ({ batch: [...c.signs.values()].filter((s) => !learned.has(s.id)).slice(0, Math.min(n, 2)), questions: [] }); pack.signReview = (c, s) => ({ mode: 'look', sign: s });
  const { call } = await open(t, { pack }), s = await call('POST', '/session'), kinds = s.steps.map((x) => x.kind), at = kinds.indexOf('signs'); assert.ok(at > kinds.indexOf('exercises') && at < kinds.indexOf('shadow'));
  assert.deepEqual((await call('GET', '/signs/next')).batch.map((x) => x.id), ['s1', 's2']); assert.deepEqual((await call('GET', '/state')).signs, { known: [], total: 3 });
  await call('POST', `/session/${s.id}`, { step: s.steps[at].id, done: true, result: { learned: ['s1', 's2', 'нет'] } }); await call('POST', `/session/${s.id}`, { step: s.steps[at].id, done: true, result: { learned: ['s1', 's2'] } });
  assert.deepEqual((await call('GET', '/state')).signs.known, ['s1', 's2']); assert.deepEqual((await call('GET', '/signs')).list.map((x) => x.box != null), [true, true, false]);
  assert.equal((await call('POST', '/signs/learned', { learned: ['s2', 's3'] })).added, 1); assert.equal((await call('POST', '/signs/learned', { learned: 'чепуха' })).added, 0); assert.deepEqual((await call('GET', '/signs/next')).batch, []);
  assert.equal((await call('GET', '/strokes/x')).code, 404);
});
test('пакет без знаков письма: ни шага, ни раздела', async (t) => { const { call } = await open(t), s = await call('GET', '/state'); assert.equal(s.signs, null); assert.ok(!s.plan.steps.some((x) => x.kind === 'signs')); assert.deepEqual((await call('GET', '/signs/next')).batch, []); });
