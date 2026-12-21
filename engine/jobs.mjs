// Очередь долгих запросов: несколько сразу, пауза на лимите подписки, повтор временных ошибок.
// Лимит не теряет работу: незаконченное задание возвращается в очередь и продолжается после сброса.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * jobs: [{ id, run: async () => результат }]. Возвращает { done: Map, failed: Map }.
 * Ошибка с kind 'limit' ставит на паузу всю очередь до resumeAt; 'busy' повторяется; 'auth' и 'unavailable' останавливают всё.
 */
export async function runJobs(jobs, { parallel = 4, busyTries = 4, log = console.log, wait = sleep, now = Date.now } = {}) {
  const queue = [...jobs], done = new Map(), failed = new Map(), tries = new Map();
  let pausedUntil = 0, stop = null;
  async function worker() {
    for (;;) {
      while (pausedUntil > now()) await wait(Math.min(60000, pausedUntil - now()));
      if (stop) return;
      const job = queue.shift(); if (!job) return;
      try { done.set(job.id, await job.run()); log(`✓ ${job.id} (${done.size}/${jobs.length})`); } catch (e) {
        if (e.kind === 'limit') {
          queue.unshift(job);
          const until = Math.max(now() + 1000, e.resumeAt || 0);
          if (until > pausedUntil) { pausedUntil = until; log(`Лимит подписки: пауза до ${new Date(until).toLocaleTimeString('ru')}, потом продолжу с ${job.id}`); }
        } else if (e.kind === 'auth' || e.kind === 'unavailable') { stop = e; failed.set(job.id, e); } else {
          const n = (tries.get(job.id) || 0) + 1; tries.set(job.id, n);
          if (n < busyTries) { log(`${job.id}: ${e.message}, попытка ${n + 1}`); await wait(e.kind === 'busy' ? 20000 : 1000); queue.push(job); } else { failed.set(job.id, e); log(`✗ ${job.id}: ${e.message}`); }
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));
  if (stop) for (const j of queue) if (!done.has(j.id)) failed.set(j.id, stop);
  return { done, failed };
}
