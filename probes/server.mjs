// Сервер страниц проб. Только 127.0.0.1. Звук, записи голоса и оценки лежат в папке данных, не в репозитории.
//   node probes/server.mjs   →  http://127.0.0.1:5190

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DATA = path.resolve(process.env.CHINESE_COURSE_DATA || 'D:\\chinese-course-data');
const PROBES = path.join(DATA, 'probes');
const PORT = Number(process.env.PORT) || 5190;
const PY = path.join(DATA, 'venvs', 'main', 'Scripts', 'python.exe');
const REC = path.join(PROBES, 'recordings');
const VOTES = path.join(PROBES, 'tts', 'votes.json');
fs.mkdirSync(REC, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wav': 'audio/wav', '.gz': 'application/gzip' };
const STATIC = [ // [префикс адреса, папка]: наружу видны только эти папки
  ['/vosk/', path.join(ROOT, 'node_modules', 'vosk-browser', 'dist')],
  ['/models/vosk/', path.join(DATA, 'models', 'vosk-cn')],
  ['/blind/', path.join(PROBES, 'tts', 'blind')],
  ['/ref/', path.join(PROBES, 'ref')],
  ['/tonedata/', path.join(PROBES, 'tones', 'web')],
  ['/rec/', REC],
  ['/', HERE],
];

// ---- Процесс анализа ---------------------------------------------------------------
let worker = null, info = { ready: false }, seq = 0;
const waiting = new Map();
function startWorker() {
  info = { ready: false };
  worker = spawn(PY, [path.join(HERE, 'worker.py')], { windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  let buf = '', err = '';
  worker.stdout.setEncoding('utf8');
  worker.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.ready) { info = m; console.log('анализ готов', JSON.stringify(m)); continue; }
      waiting.get(m.id)?.(m); waiting.delete(m.id);
    }
  });
  worker.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
  worker.on('error', (e) => { info = { ready: false, error: e.message }; });
  worker.on('exit', (code) => {
    info = { ready: false, error: `процесс анализа завершился (${code}): ${err.trim().split('\n').pop() || ''}` };
    for (const f of waiting.values()) f({ error: info.error });
    waiting.clear(); worker = null;
  });
}
function analyse(q) {
  if (!worker) startWorker();
  return new Promise((resolve) => { const id = ++seq; waiting.set(id, resolve); worker.stdin.write(JSON.stringify({ ...q, id }) + '\n'); });
}

// ---- HTTP --------------------------------------------------------------------------
const body = (req, max = 20e6) => new Promise((resolve, reject) => {
  const a = []; let n = 0;
  req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('слишком большой запрос')); req.destroy(); } else a.push(c); });
  req.on('end', () => resolve(Buffer.concat(a))); req.on('error', reject);
});
const json = (res, data, code = 200) => { res.writeHead(code, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const safe = (s) => /^[\w-]{1,60}$/.test(s || '');

const api = {
  'GET /api/status': async () => info,
  'GET /api/votes': async () => readJson(VOTES, { votes: {}, revealed: false }),
  'POST /api/votes': async (req) => {
    const cur = readJson(VOTES, { votes: {}, revealed: false });
    const v = JSON.parse(await body(req));
    if (v.reset) { fs.rmSync(VOTES, { force: true }); return { votes: {}, revealed: false }; }
    // После расшифровки оценки уже не слепые, поэтому больше не принимаются.
    if (cur.revealed) return cur;
    if (v.clip) cur.votes[v.clip] = { score: v.score, at: new Date().toISOString() };
    if (v.reveal) cur.revealed = true;
    fs.writeFileSync(VOTES, JSON.stringify(cur, null, 1));
    return cur;
  },
  'GET /api/tts/key': async () => (readJson(VOTES, {}).revealed ? readJson(path.join(PROBES, 'tts', 'key.json'), {}) : { error: 'Сначала проголосуйте' }),
  'GET /api/recordings': async () => readJson(path.join(REC, 'log.json'), []),
  'POST /api/record': async (req, url) => {
    const q = Object.fromEntries(url.searchParams);
    if (!['asr', 'tone'].includes(q.cmd) || !safe(q.session) || !safe(q.item)) return { error: 'неверный запрос' };
    const wav = await body(req);
    const dir = path.join(REC, q.session);
    fs.mkdirSync(dir, { recursive: true });
    const name = `${q.item}-${Date.now()}.wav`;
    fs.writeFileSync(path.join(dir, name), wav);
    const r = await analyse({ cmd: q.cmd, path: path.join(dir, name), session: q.session, ref: q.ref, pinyin: q.pinyin || '', vosk: q.vosk || '' });
    if (r.error) fs.renameSync(path.join(dir, name), path.join(dir, name + '.bad')); // тишина не должна портить границы голоса
    else {
      const f = path.join(REC, 'log.json');
      const log = readJson(f, []);
      log.push({ at: new Date().toISOString(), ...q, file: `${q.session}/${name}`, result: r });
      fs.writeFileSync(f, JSON.stringify(log));
    }
    return { file: `${q.session}/${name}`, ...r };
  },
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  // Чужая страница в браузере не должна слать сюда запросы.
  const origin = req.headers.origin;
  if (origin && origin !== `http://127.0.0.1:${PORT}` && origin !== `http://localhost:${PORT}`) return json(res, { error: 'чужой источник' }, 403);
  try {
    const h = api[`${req.method} ${url.pathname}`];
    if (h) return json(res, await h(req, url));
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith('/')) p += 'index.html';
    const [prefix, dir] = STATIC.find(([x]) => p.startsWith(x));
    const file = path.join(dir, p.slice(prefix.length));
    if (!file.startsWith(dir) || !TYPES[path.extname(file)] || !fs.existsSync(file)) return json(res, { error: 'Не найдено' }, 404);
    const size = fs.statSync(file).size;
    const head = { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': p.startsWith('/models/') ? 'max-age=604800' : 'no-cache', 'Accept-Ranges': 'bytes' };
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); // без диапазонов Chrome не перематывает звук
    if (m && Number(m[1]) < size) {
      const a = Number(m[1]), b = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 });
      return fs.createReadStream(file, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Length': size });
    fs.createReadStream(file).pipe(res);
  } catch (e) { json(res, { error: e.message }, 500); }
}).listen(PORT, '127.0.0.1', () => { console.log(`Пробы: http://127.0.0.1:${PORT}`); startWorker(); });
process.on('SIGINT', () => { worker?.kill(); process.exit(0); });
process.on('SIGTERM', () => { worker?.kill(); process.exit(0); });
