// SQLite движка. О языке здесь ничего нет: ref — это id из содержимого пакета, kind — вид элемента.
import Database from 'better-sqlite3';
import { LANGS } from './i18n.mjs';

const MIGRATIONS = [`
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  -- Всё, что повторяется: слова, фразы, конструкции, звуковые тренировки
  CREATE TABLE items (
    id INTEGER PRIMARY KEY, pack TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL,
    lesson INTEGER, box INTEGER NOT NULL DEFAULT 0, due TEXT NOT NULL, added TEXT NOT NULL,
    last TEXT, right_n INTEGER NOT NULL DEFAULT 0, wrong_n INTEGER NOT NULL DEFAULT 0,
    UNIQUE (pack, kind, ref));
  CREATE INDEX items_due ON items (pack, due);
  CREATE TABLE answers (id INTEGER PRIMARY KEY, at TEXT NOT NULL, day TEXT NOT NULL, pack TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, ok INTEGER NOT NULL, data TEXT NOT NULL DEFAULT '{}');
  CREATE INDEX answers_day ON answers (day);
  -- Учебные дни: шаги внутри дня копятся в steps
  CREATE TABLE day_progress (pack TEXT NOT NULL, day_id TEXT NOT NULL, steps TEXT NOT NULL DEFAULT '{}', started TEXT NOT NULL, done TEXT, PRIMARY KEY (pack, day_id));
  -- Занятие хранится целиком, чтобы вернуться после обрыва на то же место
  CREATE TABLE sessions (id INTEGER PRIMARY KEY, pack TEXT NOT NULL, day TEXT NOT NULL, started TEXT NOT NULL, finished TEXT, plan TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, results TEXT NOT NULL DEFAULT '{}', seconds INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE events (id INTEGER PRIMARY KEY, at TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, points INTEGER NOT NULL, data TEXT NOT NULL DEFAULT '{}');
  CREATE INDEX events_day ON events (day);
`];

export const DEFAULTS = {
  minutes: 45, reviewCap: 40, intro: false, lang: 'ru', theme: 'auto', speed: 1,
  show: { glyphs: false, reading: true, translation: false, colors: true },
};

const ALLOWED = { lang: LANGS, theme: ['auto', 'light', 'dark'] };

export function openDb(file) {
  const db = new Database(file);
  db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON'); db.pragma('synchronous = NORMAL');
  for (let v = db.pragma('user_version', { simple: true }); v < MIGRATIONS.length; v++) db.transaction(() => { db.exec(MIGRATIONS[v]); db.pragma(`user_version = ${v + 1}`); })();
  return db;
}
export function getSettings(db) {
  const s = structuredClone(DEFAULTS);
  for (const r of db.prepare('SELECT key, value FROM settings').all()) if (r.key in s) try { s[r.key] = JSON.parse(r.value); } catch { /* битое значение: остаётся обычное */ }
  return s;
}
export function setSettings(db, patch) {
  const put = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  db.transaction(() => { for (const [k, v] of Object.entries(patch || {})) if (k in DEFAULTS && typeof v === typeof DEFAULTS[k] && (!ALLOWED[k] || ALLOWED[k].includes(v))) put.run(k, JSON.stringify(v)); })();
  return getSettings(db);
}
/** Местная дата «2026-12-21». Все правила серии и повторения считаются в местных днях. */
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + n)); };
