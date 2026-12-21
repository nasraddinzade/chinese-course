import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pack from './pack.mjs';
import { tokensOf } from './content.mjs';
import { syllables } from './pinyin.mjs';

const line = (text, ...t) => ({ text, tokens: t.map(([w, py]) => ({ w, py })) }), L = line('你好吗？', ['你好', 'nǐ hǎo'], ['吗', 'ma']);
test('диктант: буквы важны, тоны отдельно, пустое и чепуха различаются', () => {
  assert.equal(pack.checkTyped(L, 'nihao ma').ok, true); assert.equal(pack.checkTyped(L, 'nihao ma').tones, null);
  const t = pack.checkTyped(L, 'ni3 hao4 ma'); assert.equal(t.ok, true); assert.equal(t.tones, 2);
  assert.equal(pack.checkTyped(L, '  ').empty, true); assert.equal(pack.checkTyped(L, 'xqz').unreadable, true);
  const m = pack.checkTyped(L, 'ni ma'); assert.equal(m.ok, false); assert.deepEqual(m.parts.map((p) => p.ok), [true, false, true]);
  assert.equal(pack.checkTyped(L, 'ni hao ma ma').ok, false);
});
test('слова фразы по пиньиню: латиница, эризация, слитная запись', () => {
  assert.deepEqual(tokensOf('我想喝茶。', 'wǒ xiǎng hē chá').map((t) => t.w), ['我', '想', '喝', '茶']);
  assert.deepEqual(tokensOf('现在几点？', 'xiànzài jǐ diǎn').map((t) => t.w), ['现在', '几', '点']);
  assert.deepEqual(tokensOf('我做AI Agent。', 'wǒ zuò AI Agent').map((t) => t.w), ['我', '做', 'AI Agent']);
  assert.deepEqual(tokensOf('在哪儿？', 'zài nǎr').map((t) => t.w), ['在', '哪儿']); assert.equal(tokensOf('你好', 'nǐ'), null);
  const has = (w) => ['谢谢', '星期六', '哪儿'].includes(w);
  assert.deepEqual(tokensOf('谢谢，星期六在哪儿？', 'xiè xie xīng qī liù zài nǎr', has).map((t) => `${t.w} ${t.py}`), ['谢谢 xièxie', '星期六 xīngqīliù', '在 zài', '哪儿 nǎr']);
  assert.deepEqual(tokensOf('有bug。', 'yǒu bug', has).map((t) => t.w), ['有', 'bug']);
});
test('тренажёр: верный ответ среди вариантов ровно один раз, слабые места возвращаются', () => {
  const drills = new Map([...['ma', 'da', 'shi'].flatMap((b) => [1, 2, 3, 4].map((t) => ({ id: `t-${b}${t}`, set: 'single', base: b, tones: [t], syl: [b + t], py: b, audio: b + t }))), ...['买卖', '电话'].map((w, i) => ({ id: `p-${w}`, set: 'pair', w, py: 'x', syl: ['mai3', 'mai4'], tones: i ? [4, 4] : [3, 4], audio: w }))].map((d) => [d.id, d]));
  for (let k = 0; k < 40; k++) for (const c of pack.drills({ drills }, { n: 8, lesson: k % 6, weak: ['t-ma3'] })) { assert.equal(c.options.filter((o) => o.value === c.answer).length, 1, c.ref); assert.equal(new Set(c.options.map((o) => o.value)).size, c.options.length); }
  assert.ok(pack.drills({ drills }, { n: 8, weak: ['t-ma3'] }).some((c) => c.ref === 't-ma3'));
});
const bank = JSON.parse(fs.readFileSync(new URL('../../content/zh/tones.json', import.meta.url), 'utf8'));
test('банк тонов: похожие слова совпадают по звукам и различаются тоном', () => {
  for (const m of bank.minimal) { const s = m.map((x) => syllables(x.py)); assert.equal(new Set(s.map((x) => x.map((y) => y.slice(0, -1)).join(' '))).size, 1, m[0].w); assert.equal(new Set(s.map((x) => x.join(' '))).size, m.length, m[0].w); }
});
