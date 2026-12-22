// Установка с нуля одной командой:   node scripts/setup.mjs [--lang az|en|ru] [--lesson 1] [--no-voice] [--no-shortcut] [--check]
// Каждый шаг сначала смотрит, не сделан ли он уже, поэтому после обрыва команду просто запускают ещё раз.
// Работает на голом Node: до «npm ci» зависимостей ещё нет.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawnSync } from 'node:child_process';
import { ROOT, DATA_DIR, pythonIn } from '../engine/paths.mjs';

const has = (f) => process.argv.includes(f), val = (f) => (has(f) ? process.argv[process.argv.indexOf(f) + 1] : null), CHECK = has('--check'), WIN = process.platform === 'win32';
const PACK = path.join(ROOT, 'packs', process.env.COURSE_PACK || 'zh'), SPEC = JSON.parse(fs.readFileSync(path.join(PACK, 'setup.json'), 'utf8')), PY = pythonIn(), MODELS = path.join(DATA_DIR, 'models');
const LANG = ['ru', 'az', 'en'].includes(val('--lang')) ? val('--lang') : ({ ru: 'ru', az: 'az' })[Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2)] || 'en';
const UV = '0.11.1', UV_FILES = { // суммы из выпуска uv 0.11.1
  'win32-x64': ['x86_64-pc-windows-msvc.zip', '6659250cebbd3bb6ee48bcb21a3f0c6656450d63fb97f0f069bcb532bdb688ed'], 'win32-arm64': ['aarch64-pc-windows-msvc.zip', 'b789db0c1504dd3b02c090bd5783487497cc46cc2eb71754874cdd1ef59eb52a'],
  'darwin-x64': ['x86_64-apple-darwin.tar.gz', '2103670e8e949605e51926c7b953923ff6f6befbfb55aee928f5e760c9c910f8'], 'darwin-arm64': ['aarch64-apple-darwin.tar.gz', 'f7815f739ed5d0e4202e6292acedb8659b9ae7de663d07188d8c6cbd7f96303f'],
  'linux-x64': ['x86_64-unknown-linux-gnu.tar.gz', '7c0c8069053e6e99e5911ff32b916be571f3419cd8e11bd28fb7da2c7dcaa553'], 'linux-arm64': ['aarch64-unknown-linux-gnu.tar.gz', '1340e62da1ee3c1109764340e1247e8a1a232c30dde4a0f0548976dcaa90f06d'] };

const mb = (n) => `${Math.round(n / 1e6)} MB`, say = (s) => console.log(s), sha = (f) => new Promise((res, rej) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
function run(cmd, args, opt = {}) { const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', ...opt }); if (r.error) throw new Error(`${cmd}: ${r.error.message}`); if (r.status !== 0) throw new Error(`команда завершилась с кодом ${r.status}: ${cmd} ${args.join(' ')}`); return r; }

/** Скачать файл с продолжением после обрыва и сверить сумму. Чужой или битый файл не остаётся на диске. */
export async function download({ url, size, sha256 }, to, { tries = 5, log = say } = {}) {
  if (process.env.HF_ENDPOINT) url = url.replace('https://huggingface.co', process.env.HF_ENDPOINT.replace(/\/$/, ''));
  fs.mkdirSync(path.dirname(to), { recursive: true }); const part = `${to}.part`, name = path.basename(to);
  for (let k = 1; ; k++) try {
    const have = fs.existsSync(part) ? fs.statSync(part).size : 0;
    if (!size || have < size) {
      const r = await fetch(url, { headers: have ? { Range: `bytes=${have}-` } : {} }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      let got = r.status === 206 ? have : 0, shown = Date.now(); const body = Readable.fromWeb(r.body); body.on('data', (d) => { got += d.length; if (Date.now() - shown > 5000) { shown = Date.now(); log(`  ${name}: ${mb(got)}${size ? ` / ${mb(size)}` : ''}`); } });
      await pipeline(body, fs.createWriteStream(part, { flags: got ? 'a' : 'w' }));
    }
    const sum = await sha(part); if (sum !== sha256) { fs.rmSync(part, { force: true }); throw new Error('контрольная сумма не сошлась'); }
    fs.renameSync(part, to); return;
  } catch (e) { if (k >= tries) throw new Error(`${name}: ${e.message} (${url})`); log(`  ${name}: ${e.message}, попытка ${k + 1}`); await new Promise((r) => setTimeout(r, 2000 * k)); }
}

const modelReady = (m) => { const t = path.join(MODELS, m.to); return m.unpack ? fs.existsSync(path.join(t, m.unpack, 'tokens.txt')) : fs.existsSync(t) && fs.statSync(t).size === m.size; };
const reqFile = path.join(PACK, 'py', 'requirements.txt'), stamp = path.join(DATA_DIR, 'venvs', 'main', 'installed.txt'), want = crypto.createHash('sha256').update(fs.readFileSync(reqFile, 'utf8').replace(/\r/g, '')).digest('hex');
/** Окружение, собранное до появления установщика, отметки не имеет: верим самому Python. */
const pyReady = () => fs.existsSync(PY) && ((fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === want) || (!fs.existsSync(stamp) && spawnSync(PY, ['-c', 'import kokoro, misaki.zh_frontend, sherpa_onnx, parselmouth, scipy, soundfile']).status === 0));
const clips = () => { try { return Object.keys(JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'audio', path.basename(PACK), 'index.json'), 'utf8')).clips).length; } catch { return 0; } };
const built = () => fs.existsSync(path.join(ROOT, 'dist', 'index.html'));

async function uv() {
  if (spawnSync('uv', ['--version']).status === 0) return 'uv'; const exe = path.join(DATA_DIR, 'tools', WIN ? 'uv.exe' : 'uv'); if (fs.existsSync(exe)) return exe;
  const f = UV_FILES[`${process.platform}-${process.arch}`]; if (!f) throw new Error('для этой системы поставьте uv сами: https://docs.astral.sh/uv/'); const dir = path.dirname(exe), a = path.join(dir, f[0]);
  await download({ url: `https://github.com/astral-sh/uv/releases/download/${UV}/uv-${f[0]}`, sha256: f[1] }, a);
  run(WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xf', a, '-C', dir, ...(WIN ? [] : ['--strip-components=1'])]); fs.rmSync(a); return exe;
}

const STEPS = [
  { name: 'Пакеты Node', ready: () => spawnSync(process.execPath, ['-e', "new (require('better-sqlite3'))(':memory:');require.resolve('vite');require.resolve('fastify')"], { cwd: ROOT }).status === 0, go: () => run('npm', ['ci', '--no-audit', '--no-fund'], { shell: true }) },
  { name: 'Python и библиотеки (около 1,5 ГБ на диске)', ready: pyReady, go: async () => { const u = await uv(), venv = path.join(DATA_DIR, 'venvs', 'main'); if (!fs.existsSync(PY)) run(u, ['venv', '--python', SPEC.python, venv]); run(u, ['pip', 'install', '--python', PY, '--torch-backend', 'cpu', '-r', reqFile]); fs.writeFileSync(stamp, want); } },
  { name: `Модели речи (${mb(SPEC.models.reduce((a, m) => a + m.size, 0))})`, ready: () => SPEC.models.every(modelReady), go: async () => { for (const m of SPEC.models) if (!modelReady(m)) { say(`  ${m.to}`); const t = path.join(MODELS, m.to); if (m.unpack) { const a = path.join(MODELS, path.basename(m.url)); await download(m, a); run(PY, [path.join(PACK, 'py', 'selfcheck.py'), 'unpack', a, t]); fs.rmSync(a); } else await download(m, t); } } },
  { name: 'Проверка голоса и слуха', always: true, ready: () => false, go: () => { const r = spawnSync(PY, [path.join(PACK, 'py', 'selfcheck.py')], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1', CHINESE_COURSE_DATA: DATA_DIR } }), line = (r.stdout || '').trim().split('\n').pop(); let j; try { j = JSON.parse(line); } catch { throw new Error(`проверка не прошла: ${(r.stderr || '').trim().split('\n').slice(-3).join(' ')}`); } if (!j.ok) throw new Error(`модели работают неверно: ${line}`); say(`  диктор сказал фразу, распознаватель услышал: ${j.heard}`); } },
  { name: 'Сборка интерфейса', ready: built, go: () => run('npm', ['run', 'build'], { shell: true }) },
  { name: 'Язык и ярлык', always: true, ready: () => false, soft: true, go: async () => {
    const { DB_PATH } = await import('../engine/config.mjs'); const { openDb, getSettings, setSettings } = await import('../engine/db.mjs'), first = !fs.existsSync(DB_PATH), db = openDb(DB_PATH);
    if (first || val('--lang')) setSettings(db, { lang: LANG }); const lang = getSettings(db).lang; db.close(); if (!WIN || has('--no-shortcut')) return;
    run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'scripts', 'shortcut.ps1'), '-Lang', lang]); } },
  { name: 'Озвучка уроков (все уроки: 30–60 минут; заниматься можно, не дожидаясь конца)', ready: () => has('--no-voice'), always: true, go: () => { run(process.execPath, [path.join(PACK, 'build', 'voice.mjs'), ...(val('--lesson') ? ['--lesson', val('--lesson')] : [])], { env: { ...process.env, CHINESE_COURSE_DATA: DATA_DIR } }); say(`  готовых звуков: ${clips()}`); } },
];

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error(`нужен Node 22 или новее, сейчас ${process.versions.node}: https://nodejs.org`);
  fs.mkdirSync(DATA_DIR, { recursive: true }); const free = fs.statfsSync(DATA_DIR), gb = free.bavail * free.bsize / 1e9;
  say(`Данные: ${DATA_DIR}\nСвободно ${gb.toFixed(0)} ГБ, памяти ${(os.totalmem() / 1e9).toFixed(0)} ГБ, язык объяснений: ${LANG}`);
  if (CHECK) { for (const s of STEPS) if (!s.always) say(`${s.ready() ? '✓' : '✗'} ${s.name}`); say(`  готовых звуков: ${clips()}`); return; }
  if (gb < 5 && !STEPS[1].ready()) throw new Error('нужно хотя бы 5 ГБ свободного места. Другую папку задаёт переменная CHINESE_COURSE_DATA');
  for (const [i, s] of STEPS.entries()) { const head = `[${i + 1}/${STEPS.length}] ${s.name}`; if (await s.ready()) { say(`${head}: готово`); continue; } say(head); const t = Date.now(); try { await s.go(); } catch (e) { if (!s.soft) throw e; say(`  пропущено: ${e.message}`); } say(`  ${Math.round((Date.now() - t) / 1000)} с`); }
  say(`\nВсё готово. Запуск: ${WIN ? 'ярлык на рабочем столе или scripts\\start.cmd' : 'node scripts/launch.mjs'}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'scripts', 'setup.mjs')) main().then(() => process.exit(0), (e) => { console.error(`\nУстановка остановилась: ${e.message}\nПочините причину и запустите ту же команду ещё раз: готовое не переделывается.`); process.exit(1); });
