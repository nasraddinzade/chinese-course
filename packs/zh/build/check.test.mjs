// Проверка самих проверок: правильный день проходит чисто, каждая нарочно внесённая ошибка ловится.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDay, checkExercise, applyFix } from './check.mjs';

const tok = (s) => s.map(([w, py]) => ({ w, py, ru: 'x' }));
const A = () => ({ who: 'Эмин', text: '你想喝茶吗？', ru: 'п', tokens: tok([['你', 'nǐ'], ['想', 'xiǎng'], ['喝', 'hē'], ['茶', 'chá'], ['吗', 'ma']]) });
const B = () => ({ who: 'Лю Фан', text: '我想喝一杯茶。', ru: 'п', tokens: tok([['我', 'wǒ'], ['想', 'xiǎng'], ['喝', 'hē'], ['一', 'yī'], ['杯', 'bēi'], ['茶', 'chá']]) });
const say = () => ({ text: '你想喝茶吗？', py: 'nǐ xiǎng hē chá ma', ru: 'п' });
const spec = { words: [{ w: '想' }, { w: '茶' }, { w: '杯' }], everyday: [], points: [{ id: 'g1', pattern: '想 + глагол' }], known: new Set('你 我 好 喝 一 是 不 吗'.split(' ')), names: ['艾明'], kit: ['请稍等'], cast: { 'Эмин': {}, 'Лю Фан': {} }, hero: 'Эмин' };
const good = () => ({
  dialogue: [A(), B(), A(), B(), A(), B(), A(), B()], listen: [],
  grammar: [{ id: 'g1', explain: 'Глагол 想 ставим перед другим глаголом, и получается «хочу что-то сделать»: 我想喝茶.', lines: [{ n: 0, part: '想喝' }, { n: 1, part: '想喝' }], examples: [1, 2, 3].map(() => ({ text: '我想喝茶。', py: 'wǒ xiǎng hē chá', ru: 'п' })), mistakes: [{ wrong: '我喝想茶。', right: '我想喝茶。' }], exercise: { type: 'order', items: ['喝', '我', '茶', '想'], answer: '我想喝茶。' } }],
  words: [['想', 'xiǎng'], ['茶', 'chá'], ['杯', 'bēi']].map(([w, py]) => ({ w, py, pos: 'гл.', ru: 'п', example: { text: `我想喝一杯茶。`, py: 'wǒ xiǎng hē yī bēi chá', ru: 'п' } })),
  exercises: [
    { type: 'choice', prompt: '?', options: ['茶', '杯', '想'], answer: '茶' }, { type: 'gap', text: '我___喝茶。', options: ['想', '杯', '茶'], answer: '想' },
    { type: 'order', items: ['茶', '喝', '我'], answer: '我喝茶。' }, { type: 'match', pairs: ['茶', '杯', '想', '喝'].map((zh, i) => ({ zh, ru: String(i) })) },
    { type: 'listen', say: say(), prompt: '?', options: ['а', 'б', 'в'], answer: 'а' }, { type: 'react', say: say(), options: ['我想喝茶。', '我不想喝茶。', '你好。'].map((text, i) => ({ text, py: ['wǒ xiǎng hē chá', 'wǒ bù xiǎng hē chá', 'nǐ hǎo'][i] })), answer: '我想喝茶。' },
    { type: 'translate', ru: 'п', answer: '我喝茶。' }, { type: 'choice', prompt: '?', options: ['茶', '杯', '想'], answer: '杯' }],
});
const run = (change = () => {}, o) => { const d = good(); change(d); return checkDay(d, spec, o); };
const caught = (change, re, level = 'error') => { const i = run(change); assert.ok(i.some((x) => x.level === level && re.test(`${x.where} ${x.what}`)), JSON.stringify(i)); };

test('контроль: правильный день проходит без замечаний', () => assert.deepEqual(run(), []));
test('без pypinyin проверка не притворяется успешной', () => assert.ok(run(undefined, { second: () => null }).some((x) => x.level === 'error' && /pypinyin недоступен/.test(x.what))));
for (const [name, change, re] of [
  ['неверный тон в реплике', (d) => { d.dialogue[0].tokens[3].py = 'chā'; }, /dialogue\.0 .*cha1/],
  ['неверный тон в примере', (d) => { d.grammar[0].examples[1].py = 'wǒ xiǎng hé chá'; }, /grammar\.0\.examples\.1/],
  ['разметка не складывается', (d) => { d.dialogue[1].tokens.pop(); }, /не складываются/],
  ['герой говорит непройденное', (d) => { d.dialogue[2] = { ...A(), text: '你想喝咖啡吗？', tokens: tok([['你', 'nǐ'], ['想', 'xiǎng'], ['喝', 'hē'], ['咖啡', 'kāfēi'], ['吗', 'ma']]) }; }, /герой ещё не знает: 咖 啡/],
  ['незнакомое у собеседника не объявлено', (d) => { d.dialogue[1] = { ...B(), text: '我想喝咖啡。', tokens: tok([['我', 'wǒ'], ['想', 'xiǎng'], ['喝', 'hē'], ['咖啡', 'kāfēi']]) }; }, /не внесены в listen/],
  ['грамматики нет в указанной реплике', (d) => { d.grammar[0].lines[1].part = '想去'; }, /фрагмент не найден/],
  ['пропала конструкция', (d) => { d.grammar = []; }, /нет конструкции g1/],
  ['нет карточки слова', (d) => { d.words.pop(); }, /нет карточки слова «杯»/],
  ['в примере нет слова', (d) => { d.words[2].example = { text: '我喝茶。', py: 'wǒ hē chá', ru: 'п' }; }, /в примере нет слова/],
  ['«неверно» совпадает с «верно»', (d) => { d.grammar[0].mistakes[0].wrong = '我想喝茶！'; }, /совпадают/],
  ['ответ не собирается', (d) => { d.exercises[2].items.pop(); }, /не собирается|меньше трёх/],
  ['нет типа упражнений', (d) => { d.exercises = d.exercises.filter((e) => e.type !== 'react'); }, /нет упражнения типа react/],
  ['европейская пунктуация', (d) => { d.dialogue[0].text = '你想喝茶吗?'; }, /европейская пунктуация/],
  ['цифры', (d) => { d.dialogue[1].text = '我想喝1杯茶。'; }, /цифры/],
  ['северная форма', (d) => { d.grammar[0].examples[0] = { text: '你在哪儿？', py: 'nǐ zài nǎr', ru: 'п' }; }, /северная форма/],
  ['неизвестный пол эпизодического героя', (d) => { d.dialogue[1].who = 'Кассир'; }, /не указан пол/],
]) test(`ловится: ${name}`, () => caught(change, re));
test('объявленное незнакомое слово и заученная фраза допустимы', () => {
  const i = run((d) => { d.listen = [{ w: '咖啡', py: 'kāfēi', ru: 'кофе' }]; d.dialogue[1] = { ...B(), text: '请稍等，我喝咖啡。', tokens: tok([['请', 'qǐng'], ['稍', 'shāo'], ['等', 'děng'], ['我', 'wǒ'], ['喝', 'hē'], ['咖啡', 'kāfēi']]) }; d.grammar[0].lines.pop(); });
  assert.deepEqual(i.filter((x) => x.level === 'error'), []);
});
test('упражнения: ответа нет, повторы, два пропуска', () => {
  assert.match(checkExercise({ type: 'choice', options: ['а', 'б', 'в'], answer: 'г' }).join(), /нет среди вариантов/);
  assert.match(checkExercise({ type: 'choice', options: ['а', 'а', 'в'], answer: 'а' }).join(), /повторяются/);
  assert.match(checkExercise({ type: 'gap', text: '___和___', options: ['а', 'б', 'в'], answer: 'а' }).join(), /один пропуск/);
  assert.match(checkExercise({ type: 'magic' }).join(), /неизвестный тип/);
});
test('правка по пути: точечная, удаление, чужой путь не проходит', () => {
  const d = good(); assert.equal(applyFix(d, 'dialogue.3.ru', 'н').dialogue[3].ru, 'н'); assert.equal(d.dialogue[3].ru, 'п', 'исходник цел');
  assert.equal(applyFix(d, 'exercises.0', null).exercises.length, 7);
  for (const p of ['__proto__.x', 'id', 'dialogue.99.ru', 'dialogue.x']) assert.equal(applyFix(d, p, 1), null, p);
});
