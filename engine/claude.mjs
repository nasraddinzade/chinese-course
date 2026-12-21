// Вызов claude -p по подписке. Перенесено из bookreader-helper/server/providers/claude-code.js:
// чистое окружение, чтение ответа потоком, разбор лимитов, проверка и починка JSON.
// Отличие: здесь не перевод предложений, а один большой документ, поэтому пачек и выравнивания нет.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { jsonrepair } from 'jsonrepair';

export const DATA_DIR = path.resolve(process.env.CHINESE_COURSE_DATA || 'D:\\chinese-course-data');
const WORK_DIR = path.join(DATA_DIR, 'claude-work');
const IDLE_MS = 3 * 60 * 1000;
const HARD_MS = 20 * 60 * 1000;

export class ClaudeError extends Error {
  constructor(kind, message, resumeAt = null) { super(message); this.kind = kind; this.resumeAt = resumeAt; }
}

export function cleanEnv(src = process.env) {
  const env = { ...src };
  for (const k of Object.keys(env)) {
    if (/^ANTHROPIC_/i.test(k) || /^(CLAUDECODE|CLAUDE_CODE_.*|CLAUDE_AGENT_SDK_.*|CLAUDE_PID|CLAUDE_EFFORT|USE_LOCAL_OAUTH|USE_STAGING_OAUTH)$/i.test(k)) delete env[k];
  }
  return env;
}

export function classify(message) {
  const msg = String(message || '');
  if (/usage limit|limit reached|hit your limit|weekly limit|session limit|quota|resets? (at )?\d/i.test(msg)) {
    const epoch = msg.match(/\|(\d{10})\b/);
    return new ClaudeError('limit', 'Достигнут лимит подписки Claude: ' + msg.slice(0, 200), epoch ? Number(epoch[1]) * 1000 : Date.now() + 30 * 60 * 1000);
  }
  if (/rate.?limit|429|too many requests|overloaded|529|timeout|ECONNRESET/i.test(msg)) return new ClaudeError('busy', 'Claude временно недоступен: ' + msg.slice(0, 200));
  if (/authenticat|401|oauth|log ?in|not logged|credentials/i.test(msg)) return new ClaudeError('auth', 'Claude Code не авторизован (claude auth login): ' + msg.slice(0, 160));
  return new ClaudeError('error', 'Ошибка Claude Code: ' + msg.slice(0, 300));
}

let seq = 0;
/** Инструкция в своём файле у каждого запроса: с общим именем параллельные запросы читали чужую инструкцию. */
export function systemFile(text) {
  fs.mkdirSync(WORK_DIR, { recursive: true });
  const f = path.join(WORK_DIR, `system-${process.pid}-${++seq}.txt`);
  fs.writeFileSync(f, text);
  return f;
}

/** Один запрос. Возвращает { text, usage, ms, limits }. */
export function askClaude({ system, user, model = 'opus', effort = 'medium', bin = ['claude'] }) {
  const sys = systemFile(system);
  const args = ['-p', '--model', model, '--effort', effort, '--no-session-persistence', '--system-prompt-file', sys, '--tools', '',
    '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands', '--setting-sources', '',
    '--output-format', 'stream-json', '--verbose', '--include-partial-messages'];
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const child = spawn(bin[0], [...bin.slice(1), ...args], { cwd: WORK_DIR, env: cleanEnv(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '', err = '', last = '', result = null, limits = null, killed = '', idle;
    const kick = () => { clearTimeout(idle); idle = setTimeout(() => { killed = 'нет ответа 3 минуты'; child.kill(); }, IDLE_MS); };
    const hard = setTimeout(() => { killed = 'ответ дольше 20 минут'; child.kill(); }, HARD_MS);
    const take = (line) => {
      if (!line) return;
      last = line;
      if (!line.includes('"result"') && !line.includes('"rate_limit_event"')) return;
      let ev; try { ev = JSON.parse(line); } catch { return; }
      if (ev.type === 'result') result = ev; else if (ev.type === 'rate_limit_event') limits = ev.rate_limit_info;
    };
    kick();
    child.stdout.setEncoding('utf8'); // иначе иероглиф может разрезаться на границе куска
    child.stdout.on('data', (d) => { kick(); buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { take(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
    child.stderr.on('data', (d) => { err += d; });
    const done = () => { clearTimeout(idle); clearTimeout(hard); fs.rmSync(sys, { force: true }); };
    child.on('error', (e) => { done(); reject(new ClaudeError('unavailable', 'Не найден claude: ' + e.message)); });
    child.on('close', (code) => {
      done(); take(buf.trim());
      if (!result) return reject(killed ? new ClaudeError('busy', killed) : classify(err || last || `код ${code}`));
      if (result.is_error || result.subtype !== 'success') return reject(classify(result.result || result.subtype));
      if (!String(result.result || '').trim()) return reject(new ClaudeError('empty', 'Пустой ответ Claude'));
      resolve({ text: result.result, usage: result.usage, models: Object.keys(result.modelUsage || {}), ms: Date.now() - t0, limits });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(user);
  });
}

/** JSON из ответа. repaired = true попадает в отчёт: починка могла изменить смысл. */
export function parseJson(text) {
  const s = String(text).replace(/^[\s\S]*?```(?:json)?\s*(?=\{)/i, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new ClaudeError('json', 'В ответе нет JSON');
  const body = s.slice(a, b + 1);
  try { return { json: JSON.parse(body), repaired: false }; } catch { return { json: JSON.parse(jsonrepair(body)), repaired: true }; }
}
