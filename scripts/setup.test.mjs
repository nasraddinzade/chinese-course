// Установщик: закачка продолжается после обрыва, подменённый файл не остаётся на диске, список моделей в порядке.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { download } from './setup.mjs';

const body = crypto.randomBytes(300000), sha256 = crypto.createHash('sha256').update(body).digest('hex'), quiet = { log: () => {}, tries: 3 };
async function serve(t, handler) { const s = http.createServer(handler); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-')); t.after(() => { s.closeAllConnections(); s.close(); fs.rmSync(dir, { recursive: true, force: true }); }); return { url: `http://127.0.0.1:${s.address().port}/m.bin`, to: path.join(dir, 'deep', 'm.bin') }; }

test('обрыв на середине: докачивает остаток, а не начинает заново', async (t) => {
  const ranges = [], { url, to } = await serve(t, (q, r) => { const from = Number(/bytes=(\d+)-/.exec(q.headers.range || '')?.[1] || 0); ranges.push(from); r.writeHead(from ? 206 : 200, { 'Content-Length': body.length - from }); if (ranges.length === 1) { r.write(body.subarray(0, 120000)); setTimeout(() => r.destroy(), 80); } else r.end(body.subarray(from)); });
  await download({ url, size: body.length, sha256 }, to, quiet); assert.ok(fs.readFileSync(to).equals(body)); assert.equal(ranges.length, 2); assert.ok(ranges[1] > 0, String(ranges)); assert.ok(!fs.existsSync(`${to}.part`));
});
test('подменённый файл отвергнут и не остаётся на диске', async (t) => {
  const { url, to } = await serve(t, (q, r) => r.end(Buffer.alloc(body.length))); await assert.rejects(download({ url, size: body.length, sha256 }, to, { ...quiet, tries: 1 }), /контрольная сумма/); assert.ok(!fs.existsSync(to) && !fs.existsSync(`${to}.part`));
});
test('нет файла на сервере: понятная ошибка с адресом', async (t) => { const { url, to } = await serve(t, (q, r) => { r.statusCode = 404; r.end(); }); await assert.rejects(download({ url, sha256 }, to, { ...quiet, tries: 1 }), /HTTP 404.*m\.bin/); });
test('список моделей: у каждой закреплённая версия, размер и сумма', () => {
  for (const m of JSON.parse(fs.readFileSync('packs/zh/setup.json', 'utf8')).models) { assert.match(m.url, /^https:\/\/(huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\/|github\.com\/.+\/releases\/download\/|raw\.githubusercontent\.com\/.+\/[0-9a-f]{40}\/)/); assert.match(m.sha256, /^[0-9a-f]{64}$/); assert.ok(m.size > 0); }
});
test('в репозитории только текст и код: ни моделей, ни звука, ни программ', () => {
  const files = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).stdout.split('\0').filter(Boolean); if (!files.length) return;
  assert.deepEqual(files.filter((f) => /\.(onnx|pth?|mp3|wav|ogg|exe|dll|node|sqlite|zip|bz2|gz|whl)$|node_modules\/|^dist\//i.test(f)), []); assert.deepEqual(files.filter((f) => fs.existsSync(f) && fs.statSync(f).size > 1e6), []);
});
