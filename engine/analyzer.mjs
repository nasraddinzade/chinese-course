// Процесс разбора голоса, который даёт пакет. Поднимается при первом обращении, после падения запускается снова.
import { spawn } from 'node:child_process';

export function createAnalyzer({ command, args }, { timeoutMs = 60000, log = () => {} } = {}) {
  let proc = null, state = 'off', reason = '', seq = 0, ready = null; const waiting = new Map();
  function start() {
    if (ready) return ready;
    state = 'loading'; reason = '';
    ready = new Promise((resolve) => {
      let buf = '', err = '';
      const p = spawn(command, args, { windowsHide: true, env: { ...process.env, PYTHONUTF8: '1' } }); proc = p;
      const down = (why) => { if (proc !== p) return; proc = null; ready = null; state = 'error'; reason = why; log(why); for (const f of waiting.values()) f({ error: 'Разбор голоса остановился. Попробуйте ещё раз.' }); waiting.clear(); resolve(false); };
      p.stdout.setEncoding('utf8');
      p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { let m; try { m = JSON.parse(buf.slice(0, i)); } catch { m = null; } buf = buf.slice(i + 1); if (!m) continue; if (m.ready) { state = 'ready'; resolve(true); } else { waiting.get(m.id)?.(m); waiting.delete(m.id); } } });
      p.stderr.on('data', (d) => { err = (err + d).slice(-1500); });
      p.stdin.on('error', () => {});
      p.on('error', (e) => down(`Разбор голоса не запустился: ${e.message}`));
      p.on('exit', (c) => down(`Разбор голоса завершился (${c}): ${err.trim().split('\n').pop() || ''}`));
    });
    return ready;
  }
  return {
    start, status: () => ({ state, reason }),
    async ask(q) {
      if (!(await start())) return { error: `${reason || 'Разбор голоса недоступен'}. Остальные упражнения работают.` };
      return new Promise((resolve) => {
        const id = ++seq, t = setTimeout(() => { waiting.delete(id); resolve({ error: 'Разбор занял слишком много времени. Попробуйте ещё раз.' }); }, timeoutMs);
        waiting.set(id, (m) => { clearTimeout(t); resolve(m); }); proc.stdin.write(JSON.stringify({ ...q, id }) + '\n');
      });
    },
    stop() { const p = proc; proc = null; ready = null; state = 'off'; p?.kill(); },
  };
}
