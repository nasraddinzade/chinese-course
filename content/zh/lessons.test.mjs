// Независимая проверка готовых уроков: читает файлы из репозитория, а не данные генератора.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pinyinIssues, han, spoken } from '../../packs/zh/pinyin.mjs';
import { loadContent, utterances } from '../../packs/zh/content.mjs';
import { checkExercise } from '../../packs/zh/build/check.mjs';
import { unknownParts, unseenInTasks } from '../../packs/zh/build/seen.mjs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8')), plan = read('./curriculum.json');
const lessons = fs.readdirSync(new URL('./lessons/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => read(`./lessons/${f}`)), days = lessons.flatMap((l) => l.days);

test('уроки 1–10 на месте, в каждом два дня', () => { assert.deepEqual(lessons.map((l) => l.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); for (const l of lessons) assert.equal(l.days.length, 2); });
test('диалог 8–16 реплик, герой говорит, перевод и разметка у каждой', () => {
  for (const d of days) { assert.ok(d.dialogue.length >= 8 && d.dialogue.length <= 16, d.id); assert.ok(d.dialogue.filter((l) => l.hero).length >= 3, d.id);
    for (const l of d.dialogue) { assert.ok(l.ru && /^[mf]$/.test(l.sex), l.id); assert.equal(han(l.tokens.map((t) => t.w).join('')), han(l.text), l.id); } }
});
test('слова и грамматика совпадают с планом, конструкция есть в реплике', () => {
  for (const l of lessons) l.days.forEach((d, i) => { const p = plan.lessons[l.n - 1].days[i];
    assert.deepEqual(d.words.filter((w) => !w.everyday).map((w) => w.w), p.words.map((w) => w.w), d.id); assert.deepEqual(new Set(d.grammar.map((g) => g.id)), new Set(p.grammar), d.id);
    for (const g of d.grammar) { assert.ok(g.lines.length, `${d.id} ${g.id}`); for (const x of g.lines) assert.ok(d.dialogue[x.n].text.includes(x.part), `${d.id} ${g.id} ${x.part}`); assert.ok(g.examples.length >= 3 && g.examples.length <= 5 && g.mistakes.length && g.exercise, g.id); } });
});
test('пиньинь всех фраз без ошибок и каждую можно произнести', () => {
  const all = lessons.flatMap((l) => [...utterances(l)]); assert.ok(all.length > 800);
  assert.deepEqual(pinyinIssues(all.map((u) => ({ where: u.where, text: u.text, py: u.py }))).filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.what}`), []);
  for (const u of all) assert.doesNotThrow(() => spoken(u.text, u.py), u.where);
});
test('упражнения решаемы, не меньше пяти типов в день', () => { for (const d of days) { assert.ok(new Set(d.exercises.map((e) => e.type)).size >= 5, d.id); for (const e of [...d.exercises, ...d.grammar.map((g) => g.exercise)]) assert.deepEqual(checkExercise(e), [], `${d.id} ${e.id}`); } });
test('приложение видит уроки: у фраз есть слова и слоги, id не повторяются', () => {
  const c = loadContent({ contentDir: new URL('.', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), audioDir: 'нет' }); assert.equal(c.days.size, 20); assert.equal(c.course.length, 70);
  for (const l of c.lines.values()) assert.ok(l.tokens.some((t) => t.syl?.length), l.id);
  for (const d of c.days.values()) for (const g of d.grammar) for (const e of g.examples) assert.ok(e.tokens?.length, `${g.id} ${e.text}`);
  const ids = days.flatMap((d) => [...d.dialogue, ...d.exercises].map((x) => x.id)); assert.equal(new Set(ids).size, ids.length);
});

test('задания не спрашивают о том, чего ещё не показывали', () => {
  const words = plan.lessons.flatMap((l) => l.days.flatMap((d) => d.words.map((w) => w.w)));
  assert.deepEqual(unseenInTasks(lessons, words).map((u) => `${u.where}: ${u.text} → ${u.unknown.join(' ')}`), []);
  // Контроль: та самая фраза, на которой споткнулся ученик, обязана ловиться
  const broken = structuredClone(lessons); broken[0].days[0].exercises[6].say.text = '不好意思，叫什么来着？'; broken[0].days[0].listen.push({ w: '不好意思', py: 'bù hǎoyìsi', ru: 'x' });
  assert.match(unseenInTasks(broken, words).map((u) => u.where + u.unknown.join()).join(), /1\.1 exercises\.6.*意思/); assert.deepEqual(unknownParts('我喝茶', new Set(['我', '喝'])), ['茶']);
});
