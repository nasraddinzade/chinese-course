// Независимая проверка плана: читает готовый файл и официальный PDF, а не данные генератора.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pinyinIssues } from '../../probes/content/check.mjs';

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
test('живая речь: у каждого урока цель, три настоящих ответа, заминка, фраза-спасение и надписи', () => {
  for (const l of plan.lessons) {
    const r = l.real; assert.ok(r, `урок ${l.n}`);
    assert.ok(r.can && r.twist, `урок ${l.n}`); assert.equal(r.hear.length, 3, `урок ${l.n}`); assert.ok(r.screen.length >= 3, `урок ${l.n}`);
    for (const x of [...r.hear, r.save, ...r.screen]) { assert.match(x.text, /\p{Script=Han}/u, `урок ${l.n}: ${x.text}`); assert.ok(x.py && x.ru, `урок ${l.n}: ${x.text}`); }
  }
});
test('пиньинь живых фраз и надписей без ошибок', () => {
  const list = plan.lessons.flatMap((l) => [...l.real.hear, l.real.save, ...l.real.screen].map((x) => ({ where: `урок ${l.n}`, text: x.text, py: x.py })));
  assert.deepEqual(pinyinIssues(list).filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.what}`), []);
});
test('тонкости жизни: у каждой источник, повторов нет, ручные правки на месте', () => {
  const all = plan.lessons.flatMap((l) => l.know.map((k) => ({ n: l.n, ...k })));
  assert.ok(all.length >= 80, String(all.length));
  for (const k of all) { assert.match(k.url, /^https?:\/\//, `урок ${k.n}`); assert.ok(['official', 'press', 'guide', 'people'].includes(k.basis), `урок ${k.n}: ${k.basis}`); }
  assert.equal(new Set(all.map((k) => k.fact)).size, all.length, 'одинаковые тонкости');
  const fix = JSON.parse(fs.readFileSync(new URL('./corrections.json', import.meta.url), 'utf8'));
  for (const c of fix.hero.scenes) assert.equal(days.find((d) => d.id === c.day).scene, c.scene, c.day);
  for (const c of fix.hero.know_drop) assert.ok(!plan.lessons[c.n - 1].know.some((k) => k.fact.startsWith(c.starts)), c.starts);
});
test('история про путешественника: ни старой героини, ни работы по найму, ни России', () => {
  const bad = /(?<![а-яё])Анн[аеуыо](?![а-яё])|安娜|Росси|俄罗斯|вид на жительство|больничн|испытательн/i;
  for (const l of plan.lessons) for (const t of [l.title, ...l.days.flatMap((d) => [d.title, d.scene]), l.real.can, l.real.twist, ...l.know.map((k) => k.fact)]) assert.doesNotMatch(t, bad, `урок ${l.n}: ${t}`);
  for (const g of plan.grammar) assert.doesNotMatch(g.example, bad, g.id);
  assert.equal(plan.cast[0].name, '艾明');
  assert.ok(plan.lessons.filter((l) => l.days.some((d) => d.scene.includes('Эмин'))).length >= 65);
});
test('личных данных ученика в плане нет: репозиторий открыт', () => assert.doesNotMatch(JSON.stringify(plan), /Рамин|拉明/));
test('нужное с первых дней стоит рано', () => {
  const at = (w) => Number(plan.lessons.find((l) => l.days.some((d) => d.words.some((x) => x.w === w))).n);
  for (const [w, max] of [['几', 2], ['要', 2], ['谢谢', 2], ['电话', 7]]) assert.ok(at(w) <= max, `${w}: урок ${at(w)}`);
});
test('урок опирается только на более ранние', () => { for (const l of plan.lessons) assert.ok(l.reliesOn.every((x) => x < l.n), `урок ${l.n}`); });
test('все бытовые темы из задания есть', () => {
  const t = new Set(plan.lessons.map((l) => l.topic));
  for (const x of ['знакомство', 'числа и деньги', 'магазин', 'еда и кафе', 'транспорт и такси', 'дорога и направления', 'время и планы', 'погода', 'жильё и аренда', 'врач и аптека', 'работа', 'телефон и мессенджеры', 'просьбы и жалобы', 'поход в гости', 'путешествие']) assert.ok(t.has(x), x);
});
