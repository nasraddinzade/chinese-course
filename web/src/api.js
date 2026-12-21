// Запросы к серверу. Ошибка всегда приходит понятным текстом.
export async function api(url, { method, body, raw } = {}) {
  let r;
  try { r = await fetch('/api' + url, { method: method || (body || raw ? 'POST' : 'GET'), headers: raw ? { 'Content-Type': 'audio/wav' } : body ? { 'Content-Type': 'application/json' } : {}, body: raw || (body && JSON.stringify(body)) }); } catch { throw new Error('Приложение не отвечает. Проверьте, что окно сервера открыто, и обновите страницу.'); }
  const j = await r.json().catch(() => ({ error: 'Сервер ответил непонятно' }));
  if (!r.ok) throw new Error(j.error || `Ошибка ${r.status}`);
  return j;
}
