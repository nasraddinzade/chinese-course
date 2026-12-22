// Двойной щелчок по ярлыку: оба запуска удачны, сервер один. Настоящий сбой виден как сбой.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const kill = (p) => { if (p.exitCode === null) spawnSync('taskkill', ['/pid', String(p.pid), '/t', '/f']); };
const go = (env) => { const e = { ...process.env, COURSE_NO_OPEN: '1', ...env }; delete e.NODE_TEST_CONTEXT; const p = spawn(process.execPath, ['scripts/launch.mjs'], { env: e }); p.out = ''; p.stdout.on('data', (d) => { p.out += d; }); p.stderr.on('data', (d) => { p.out += d; }); p.done = new Promise((r) => p.once('exit', r)); return p; };
const until = async (f, ms = 40000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
const skip = process.platform !== 'win32' || !fs.existsSync('dist/index.html');

test('три щелчка подряд: один сервер, ошибок нет', { skip }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-')), env = { PORT: String(await freePort()), COURSE_DB: path.join(dir, 'db.sqlite') }, all = [go(env), go(env), go(env)];
  t.after(async () => { all.forEach(kill); await Promise.all(all.map((p) => p.done)); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });
  assert.ok(await until(() => all.every((p) => p.out.includes('Открываю'))), all.map((p) => p.out).join('\n---\n'));
  assert.ok(await until(() => all.filter((p) => p.exitCode === 0).length === 2)); assert.equal(all.filter((p) => p.exitCode === null).length, 1);
  assert.equal(all.filter((p) => p.out.includes('Готово:')).length, 1); assert.ok(all.every((p) => !/занят|не запустился/.test(p.out)));
});
test('порт занят чужой программой: честная ошибка, а не вечное ожидание', { skip }, async (t) => {
  const s = net.createServer((c) => c.destroy()); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => s.close());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-')), p = go({ PORT: String(s.address().port), COURSE_DB: path.join(dir, 'db.sqlite') }); assert.equal(await p.done, 1); assert.match(p.out, /занят[\s\S]*не запустился/);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});
