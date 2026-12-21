import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classify, cleanEnv, parseJson, systemFile } from './claude.mjs';
import { runJobs } from './jobs.mjs';

test('у параллельных запросов разные файлы инструкций', () => {
  const f = ['один', 'два', 'три'].map(systemFile);
  assert.deepEqual(f.map((x) => fs.readFileSync(x, 'utf8')), ['один', 'два', 'три']);
  f.forEach((x) => fs.unlinkSync(x));
});
test('лимит отличается от входа и от временной ошибки, чужие ключи не проходят', () => {
  const lim = classify('Claude usage limit reached|1900000000');
  assert.equal(lim.kind, 'limit'); assert.equal(lim.resumeAt, 1900000000000);
  assert.equal(classify('429 too many requests').kind, 'busy');
  assert.equal(classify('OAuth session expired and could not be refreshed').kind, 'auth');
  assert.deepEqual(Object.keys(cleanEnv({ ANTHROPIC_API_KEY: 'x', CLAUDECODE: '1', CLAUDE_CODE_X: '1', PATH: 'p' })), ['PATH']);
  assert.deepEqual(parseJson('вот:\n```json\n{"a":"он сказал "да" и ушёл"}\n```').repaired, true);
  assert.throws(() => parseJson('извините'), /нет JSON/);
});

const err = (kind, resumeAt) => Object.assign(new Error(kind), { kind, resumeAt });
const quiet = { log: () => {} };
test('очередь: лимит подписки ставит на паузу до сброса и не теряет задание', async () => {
  let clock = 1000, hits = 0; const waits = [];
  const jobs = [{ id: 'а', run: async () => { if (!hits++) throw err('limit', 61000); return 1; } }, { id: 'б', run: async () => 2 }];
  const r = await runJobs(jobs, { ...quiet, parallel: 1, now: () => clock, wait: async (ms) => { waits.push(ms); clock += ms; } });
  assert.deepEqual([...r.done], [['а', 1], ['б', 2]]); assert.equal(r.failed.size, 0);
  assert.equal(waits.reduce((a, b) => a + b, 0), 60000);
});
test('очередь: временная ошибка повторяется, постоянная сдаётся, без входа всё останавливается', async () => {
  let n = 0;
  const a = await runJobs([{ id: 'x', run: async () => { if (n++ < 2) throw err('busy'); return 'ok'; } }, { id: 'y', run: async () => { throw err('json'); } }], { ...quiet, wait: async () => {} });
  assert.equal(a.done.get('x'), 'ok'); assert.equal(a.failed.get('y').kind, 'json');
  let ran = 0; const b = await runJobs(['1', '2', '3'].map((id) => ({ id, run: async () => { ran++; throw err('auth'); } })), { ...quiet, parallel: 1, wait: async () => {} });
  assert.equal(ran, 1); assert.equal(b.failed.size, 3);
});
