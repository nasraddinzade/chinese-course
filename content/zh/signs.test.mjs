// Иероглифы: порядок и состав верны, подсказки не ссылаются на то, чего в знаке нет, а в пояснениях курса нет знаков без чтения.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pack from '../../packs/zh/pack.mjs';
import { plainReading } from '../../packs/zh/content.mjs';

const list = JSON.parse(fs.readFileSync(new URL('./signs.json', import.meta.url), 'utf8')).signs, HAN = /\p{Script=Han}/u;
const c = pack.load({ audioDir: 'нет', lang: 'ru' });
test('знаки: без повторов, по пять, у каждого есть черты и подсказка', () => {
  assert.equal(new Set(list.map((s) => s.c)).size, list.length); for (let n = 1; n <= list.length / 5; n++) assert.equal(list.filter((s) => s.set === n).length, 5);
  for (const s of list) { const d = pack.strokes(s.c); assert.ok(d, s.c); assert.equal(d.strokes.length, s.split.length, `${s.c}: черты и части`); assert.ok(s.story && s.ru && s.py, s.c); for (const x of s.like) assert.ok(pack.strokes(x), `${s.c}: ${x}`); }
  assert.equal(pack.strokes('../../../package'), null); assert.equal(pack.strokes('ab'), null);
});
test('знаки: подсвечивается верная часть', () => {
  const lit = (ch, part) => { const s = list.find((x) => x.c === ch), p = s.parts.find((x) => x.c === part); return s.split.filter((x) => x === p.at).length; };
  assert.equal(lit('好', '女'), 3); assert.equal(lit('学', '子'), 3); assert.equal(lit('学', '冖'), 2); assert.equal(lit('那', '阝'), 2);
});
test('урок знаков: по порядку, вопросы решаемы, выученное не повторяется', () => {
  const ids = list.map((s) => `s-${s.c}`);
  for (const known of [0, 5, 60, 115]) for (let k = 0; k < 10; k++) {
    const { batch, questions } = pack.signLesson(c, new Set(ids.slice(0, known))); assert.deepEqual(batch.map((s) => s.id), ids.slice(known, known + 5));
    for (const q of questions) { if (q.options) { assert.equal(q.options.length, 4, q.ref); assert.equal(q.options.filter((o) => o.value === q.answer).length, 1); assert.equal(new Set(q.options.map((o) => o.label || o.glyph)).size, 4, `${q.ref} ${q.mode}`); } if (q.mode === 'find') assert.ok(q.line.text.includes(q.answer), q.ref); }
  }
  assert.deepEqual(pack.signLesson(c, new Set(ids)).batch, []);
  for (const s of c.signs.values()) for (let b = 0; b < 4; b++) assert.ok(pack.signReview(c, s, b).sign);
  assert.equal(pack.readable('你好', new Set(['s-你'])), false); assert.equal(pack.readable('你好', new Set(['s-你', 's-好'])), true);
});
test('пояснения читаются без иероглифов: у каждого китайского слова есть чтение', () => {
  // Эти поля экран рисует с разметкой: пиньинь у них свой
  const own = new Set(['text', 'w', 'zh', 'answer', 'options', 'items', 'pairs', 'part', 'wrong', 'right', 'accept', 'tokens', 'py', 'id', 'url', 'audio', 'signs']);
  for (const lang of ['ru', 'az', 'en']) {
    const x = pack.load({ audioDir: 'нет', lang }), bad = [], seen = new WeakSet();
    const see = (o, at) => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); for (const [k, v] of Object.entries(o)) { if (own.has(k)) continue; if (typeof v === 'string') { if (HAN.test(v.replace(/⟦[^⟧]*⟧/g, '')) || /⟦[^⟧]*\|\s*⟧/.test(v)) bad.push(`${at}.${k}: ${v.slice(0, 60)}`); } else see(v, `${at}.${k}`); } };
    for (const [id, d] of x.days) see({ ...d, exercises: d.exercises.map(({ why, prompt, situation }) => ({ why, prompt, situation })) }, id); see(x.allPoints, 'карта'); assert.deepEqual(bad, [], lang);
  }
  assert.equal(plainReading('«⟦你|nǐ⟧⟦好|hǎo⟧»'), '«nǐ hǎo»');
});
