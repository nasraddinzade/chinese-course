// Запуск курса одним щелчком: сборка, если код изменился, сервер, браузер. Работает на голом Node, без зависимостей.
// Щёлкнули дважды — второй запуск ждёт первого, а не поднимает второй сервер.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT, openUrl } from '../engine/paths.mjs';

const PORT = Number(process.env.PORT) || 5185, URL_ = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Отвечает ли сервер. Не fetch: на сразу оборванном соединении он не завершается никогда, и Node молча выходит. */
const alive = () => new Promise((res) => { const end = (v) => { clearTimeout(t); q.destroy(); res(v); }, t = setTimeout(() => end(false), 2000), q = http.get(`${URL_}/api/settings`, (r) => { r.resume(); end(r.statusCode === 200); }); q.on('error', () => end(false)); });
const show = () => { console.log(`Открываю ${URL_}`); if (!process.env.COURSE_NO_OPEN) openUrl(`${URL_}/`); };
/** Именованный канал как замок: занят, пока жив первый запуск, и сам освобождается, даже если тот упал. */
const lock = () => new Promise((res) => { const s = net.createServer(); s.once('error', () => res(null)); s.listen(process.platform === 'win32' ? `\\\\.\\pipe\\chinese-course-${PORT}` : path.join(ROOT, `.launch-${PORT}.sock`), () => res(s)); });
const npm = (...a) => { if (spawnSync('npm', a, { cwd: ROOT, stdio: 'inherit', shell: true }).status !== 0) throw new Error(`не получилось: npm ${a.join(' ')}`); };

function newest(p) { const st = fs.statSync(p); return st.isDirectory() ? Math.max(0, ...fs.readdirSync(p).map((f) => newest(path.join(p, f)))) : st.mtimeMs; }
/** Собирать каждый раз незачем: только если интерфейс новее сборки. */
function stale() { const out = path.join(ROOT, 'dist', 'index.html'); return !fs.existsSync(out) || ['web', 'packs', 'engine/i18n', 'package.json', 'vite.config.js'].some((p) => newest(path.join(ROOT, p)) > fs.statSync(out).mtimeMs); }

/** После обновления курса могли понадобиться новые библиотеки. */
const lacking = () => Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies).some((d) => !fs.existsSync(path.join(ROOT, 'node_modules', d)));

async function main() {
  let held = null;
  for (let i = 0, said = false; ; i++) {
    if (await alive()) { show(); return 0; }
    if ((held = await lock())) break;
    if (!said) { console.log('Курс уже запускается, жду…'); said = true; }
    if (i > 240) throw new Error('другой запуск не закончился за две минуты');
    await sleep(500);
  }
  if (await alive()) { held.close(); show(); return 0; } // первый успел подняться между проверкой и замком
  if (lacking()) npm('install');
  if (stale()) npm('run', 'build');
  const server = spawn(process.execPath, [path.join(ROOT, 'engine', 'server.mjs')], { cwd: ROOT, stdio: 'inherit' }), gone = new Promise((r) => server.once('exit', (c) => r(c ?? 0)));
  let code; gone.then((c) => { code = c; });
  for (let i = 0; code === undefined && !(await alive()); i++) { if (i > 240) { server.kill(); throw new Error('сервер не ответил за две минуты'); } await sleep(250); }
  if (code !== undefined) throw new Error(`сервер завершился сразу (${code})`);
  held.close(); show();
  return gone;
}
setInterval(() => {}, 1000); // выходим только сами и с понятным итогом, а не потому что «нечего ждать»
main().then((c) => process.exit(c), (e) => { console.error(`\nКурс не запустился: ${e.message}`); process.exit(1); });
