// Обнуление прогресса: день, урок или весь курс. Без точной фразы ничего не стирает, перед стиранием делает копию базы.
import fs from 'node:fs';
import path from 'node:path';

const TABLES = ['items', 'answers', 'day_progress', 'sessions', 'events'], KEEP = 10;
export const samePhrase = (a, b) => { const n = (s) => String(s ?? '').trim().toLowerCase().replace(/ё/g, 'е').replace(/,/g, '.').replace(/\s+/g, ' '); return !!n(a) && n(a) === n(b); };

export function resetStore({ db, pack, content, dir, tr = () => (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s) }) {
  const maps = () => ({ word: content().words, line: content().lines, point: content().points });
  /** Что входит в выбранное. Неизвестное — null. */
  function target(scope, id) {
    const c = content(), t = tr();
    if (scope === 'course') return { scope, id: null, phrase: t('весь курс'), title: t('Весь курс'), days: null };
    if (scope === 'lesson') { const l = c.course.find((x) => String(x.n) === String(id) && x.ready); return l && { scope, id: String(l.n), phrase: t('урок {n}', { n: l.n }), title: `${t('Урок {n}', { n: l.n })}. ${l.title}`, days: new Set(l.days.map((d) => d.id)) }; }
    if (scope === 'day') { const d = c.days.get(String(id)); return d ? { scope, id: d.id, phrase: t('день {n}', { n: d.id }), title: `${t('День {n}', { n: d.id })}. ${d.title}`, days: new Set([d.id]) } : null; }
    return null;
  }
  const itemsOf = (t) => { const m = maps(); return db.prepare('SELECT * FROM items WHERE pack = ?').all(pack.id).filter((i) => !t.days || t.days.has(m[i.kind]?.get(i.ref)?.day)); };
  const openOf = (t) => db.prepare('SELECT id, plan FROM sessions WHERE pack = ? AND finished IS NULL').all(pack.id).filter((s) => !t.days || JSON.parse(s.plan).steps.some((x) => t.days.has(x.day)));
  /** Что именно пропадёт. Показываем до подтверждения. */
  function preview(scope, id) {
    const t = target(scope, id); if (!t) return null;
    const items = itemsOf(t), n = (k) => items.filter((i) => i.kind === k).length, days = db.prepare('SELECT * FROM day_progress WHERE pack = ?').all(pack.id).filter((d) => !t.days || t.days.has(d.day_id));
    const lost = { done: days.filter((d) => d.done).length, started: days.filter((d) => !d.done).length, words: n('word'), points: n('point'), lines: n('line'), drills: n('drill'), signs: n('sign'), session: openOf(t).length > 0, xp: t.days ? 0 : db.prepare('SELECT COALESCE(SUM(points), 0) AS x FROM events').get().x };
    return { scope: t.scope, id: t.id, phrase: t.phrase, title: t.title, lost, empty: !Object.values(lost).some(Boolean) };
  }
  function backup() {
    fs.mkdirSync(dir, { recursive: true }); let name; do name = `reset-${Date.now()}.sqlite`; while (fs.existsSync(path.join(dir, name)));
    db.prepare('VACUUM INTO ?').run(path.join(dir, name));
    for (const f of fs.readdirSync(dir).filter((x) => /^reset-\d+\.sqlite$/.test(x)).sort().slice(0, -KEEP)) fs.rmSync(path.join(dir, f), { force: true });
    return name;
  }
  return {
    preview,
    run(scope, id, phrase) {
      const t = target(scope, id); if (!t) return { error: tr()('Такого дня или урока нет'), code: 404 };
      if (!samePhrase(phrase, t.phrase)) return { error: tr()('Чтобы обнулить, впишите точно: {p}', { p: t.phrase }), code: 400 };
      const saved = backup();
      db.transaction(() => {
        if (!t.days) { for (const x of ['items', 'answers', 'day_progress', 'sessions']) db.prepare(`DELETE FROM ${x} WHERE pack = ?`).run(pack.id); db.prepare('DELETE FROM events').run(); return; }
        const drop = db.prepare('DELETE FROM items WHERE id = ?'), ans = db.prepare('DELETE FROM answers WHERE pack = ? AND kind = ? AND ref = ?');
        for (const i of itemsOf(t)) { drop.run(i.id); ans.run(pack.id, i.kind, i.ref); }
        for (const s of openOf(t)) db.prepare('DELETE FROM sessions WHERE id = ?').run(s.id);
        // Сами записи о занятиях остаются с нулём очков: дни подряд человек честно отзанимался.
        for (const d of t.days) { db.prepare('DELETE FROM day_progress WHERE pack = ? AND day_id = ?').run(pack.id, d); db.prepare("UPDATE events SET points = 0 WHERE (kind = 'day' OR kind LIKE 'step:%') AND json_extract(data, '$.day') = ?").run(d); }
      })();
      return { ok: true, title: t.title, backup: saved };
    },
    /** Вернуть базу к состоянию перед обнулением. Только если после него ничего нового не записано. */
    undo(name) {
      const file = path.join(dir, String(name)); if (!/^reset-\d+\.sqlite$/.test(String(name)) || !fs.existsSync(file)) return { error: tr()('Копия не найдена'), code: 404 };
      const since = new Date(Number(name.match(/\d+/)[0])).toISOString();
      const fresh = ['sessions', 'events', 'answers'].some((t) => db.prepare(`SELECT 1 FROM ${t} WHERE ${t === 'sessions' ? 'started' : 'at'} > ? LIMIT 1`).get(since));
      if (fresh) return { error: tr()('После обнуления вы уже занимались. Возврат стёр бы новое, поэтому он закрыт. Копия лежит в папке данных.'), code: 409 };
      db.prepare('ATTACH ? AS old').run(file);
      try { db.transaction(() => { for (const t of TABLES) { db.prepare(`DELETE FROM main.${t}`).run(); db.prepare(`INSERT INTO main.${t} SELECT * FROM old.${t}`).run(); } })(); } finally { db.exec('DETACH old'); }
      return { ok: true };
    },
  };
}
