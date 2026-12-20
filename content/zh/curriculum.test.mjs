// Независимая проверка плана: читает готовый файл и официальный PDF, а не данные генератора.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const plan = JSON.parse(fs.readFileSync(new URL('./curriculum.json', import.meta.url), 'utf8'));
const days = plan.lessons.flatMap((l) => l.days);
const pdf = path.join(process.env.CHINESE_COURSE_DATA || 'D:\\chinese-course-data', 'hsk/syllabus-a/s.txt');

test('70 уроков по два дня, у каждого дня сцена', () => {
  assert.deepEqual(plan.lessons.map((l) => l.n), Array.from({ length: 70 }, (_, i) => i + 1));
  for (const l of plan.lessons) { assert.equal(l.days.length, 2, `урок ${l.n}`); l.days.forEach((d) => assert.ok(d.title && d.scene, d.id)); }
});
test('каждое слово стоит ровно в одном дне', () => {
  const seen = new Map();
  for (const d of days) for (const w of d.words) { assert.ok(!seen.has(w.w), `${w.w}: ${seen.get(w.w)} и ${d.id}`); assert.ok(w.py, w.w); seen.set(w.w, d.id); }
  assert.ok(seen.size >= 1950, String(seen.size));
});
test('слова официального PDF уровней 1–4 есть в плане', { skip: !fs.existsSync(pdf) }, () => {
  const have = new Set(days.flatMap((d) => d.words.map((w) => w.w))), lost = [];
  for (const l of fs.readFileSync(pdf, 'utf8').split('\n')) {
    const m = l.trim().match(/^\d+\s+([1-4])(?:（[^）]*）)?\s+([\p{Script=Han}]+)\d?\s+[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/iu);
    if (m && !have.has(m[2])) lost.push(m[2]);
  }
  assert.ok(lost.length <= 5, `нет в плане ${lost.length}: ${lost.slice(0, 30).join(' ')}`);
});
test('нагрузка: новых слов в день не больше 25, в первые два дня не больше 20', () => {
  for (const d of days) assert.ok(d.words.length <= 25, `${d.id}: ${d.words.length}`);
  for (const d of days.slice(0, 2)) assert.ok(d.words.length <= 20, `${d.id}: ${d.words.length}`);
});
test('грамматика: ссылки сходятся, у каждой конструкции пример, строки программы не потеряны', () => {
  const ids = new Set(plan.grammar.map((g) => g.id));
  assert.equal(ids.size, plan.grammar.length, 'id повторяются');
  for (const g of plan.grammar) assert.equal(g.hsk, plan.lessons[Number(g.day.split('.')[0]) - 1].hsk, `${g.id}: уровень не совпадает с уроком`);
  assert.deepEqual(new Set(days.flatMap((d) => d.grammar)), ids);
  for (const g of plan.grammar) { assert.match(g.example, /\p{Script=Han}/u, g.id); assert.ok(g.official.length, g.id); }
  assert.ok(plan.deferred.every((d) => d.why), 'отложено без причины');
});
test('урок опирается только на более ранние', () => { for (const l of plan.lessons) assert.ok(l.reliesOn.every((x) => x < l.n), `урок ${l.n}`); });
test('все бытовые темы из задания есть', () => {
  const t = new Set(plan.lessons.map((l) => l.topic));
  for (const x of ['знакомство', 'числа и деньги', 'магазин', 'еда и кафе', 'транспорт и такси', 'дорога и направления', 'время и планы', 'погода', 'жильё и аренда', 'врач и аптека', 'работа', 'телефон и мессенджеры', 'просьбы и жалобы', 'поход в гости', 'путешествие']) assert.ok(t.has(x), x);
});
