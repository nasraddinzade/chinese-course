// Проверка самих проверок: правильный урок проходит чисто, каждая нарочно внесённая ошибка ловится.

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLesson, syllables, byPypinyin, segment, pinyinIssues } from './check.mjs';
import fs from 'node:fs';
import { classify, cleanEnv, parseJson, systemFile } from './claude.mjs';
import { forms, parseCsv } from './hsk.mjs';

const spec = { level: 1, known: '你 我 好 喝 一 是 不 吗', grammar: ['想 + глагол'] };
const hsk = { exam: new Map([['想', 1], ['茶', 1], ['杯', 1], ['咖啡', 2], ['银行', 2], ['哪儿', 1], ['在', 1]]) };
const line = (speaker, text, tokens) => ({ speaker, text, ru: 'перевод', tokens: tokens.map(([w, py]) => ({ w, py, ru: 'x' })) });
const A = () => line('A', '你想喝茶吗？', [['你', 'nǐ'], ['想', 'xiǎng'], ['喝', 'hē'], ['茶', 'chá'], ['吗', 'ma']]);
const B = () => line('B', '我想喝一杯茶。', [['我', 'wǒ'], ['想', 'xiǎng'], ['喝', 'hē'], ['一', 'yī'], ['杯', 'bēi'], ['茶', 'chá']]);
const good = () => ({
  characters: [{ id: 'A', name: '王雷' }, { id: 'B', name: '安娜' }],
  dialogue: [A(), B(), A(), B(), A(), B(), A(), B()],
  grammar: [{ id: 'g1', pattern: '想 + глагол', lines: [0, 1], anchor: ['想喝', '想喝'], examples: [1, 2, 3].map(() => ({ text: '我想喝茶', py: 'wǒ xiǎng hē chá', ru: '' })), mistakes: [{ wrong: '我喝想茶', right: '我想喝茶' }], exercise: { type: 'order', items: ['喝', '我', '茶', '想'], answer: '我想喝茶' } }],
  words: [['想', 'xiǎng'], ['茶', 'chá'], ['杯', 'bēi']].map(([w, py]) => ({ w, py, hsk: 1 })),
  exercises: ['choice', 'gap', 'listen', 'match', 'translate'].map((type) => ({ type, items: ['茶', '杯'], answer: '茶' })),
});
const run = (change = () => {}) => { const l = good(); change(l); return checkLesson(l, { hsk, spec }).issues; };
const caught = (change, re, level = 'error') => { const i = run(change); assert.ok(i.some((x) => x.level === level && re.test(x.what)), JSON.stringify(i)); };

test('контроль: правильный урок проходит без замечаний', () => assert.deepEqual(run(), []));
test('pypinyin действительно отвечает (иначе второй проверки нет)', () => assert.deepEqual(byPypinyin(['你好', '']), [['ni3', 'hao3'], []]));
test('неверный тон', () => caught((l) => { l.dialogue[0].tokens[3].py = 'chā'; }, /слог 4: в уроке cha1, pinyin-pro cha2, pypinyin cha2/));
test('пропущенный слог', () => caught((l) => { l.dialogue[0].tokens[3].py = ''; }, /слогов 4/));
test('разметка не складывается в реплику', () => caught((l) => { l.dialogue[1].tokens.pop(); }, /не складывается/));
test('слово выше уровня', () => caught((l) => { l.dialogue[2] = line('A', '你想喝咖啡吗？', [['你', 'nǐ'], ['想', 'xiǎng'], ['喝', 'hē'], ['咖啡', 'kāfēi'], ['吗', 'ma']]); }, /«咖啡» \(HSK 2\) выше уровня 1 и не объявлено/));
test('слово урока не звучит в диалоге', () => caught((l) => { l.words.push({ w: '在', py: 'zài', hsk: 1 }); }, /не встречается в диалоге/));
test('неверная пометка HSK', () => caught((l) => { l.words[0].hsk = 3; }, /пометка HSK 3, по списку 1/, 'review'));
test('грамматики нет в указанной реплике', () => caught((l) => { l.grammar[0].anchor[1] = '想去'; }, /фрагмент не найден/));
test('ответ не собирается из слов', () => caught((l) => { l.grammar[0].exercise.items.pop(); }, /не собирается/));
test('ответа нет среди вариантов', () => caught((l) => { l.exercises[0].answer = '水'; }, /нет среди вариантов/));
test('без pypinyin проверка не притворяется успешной', () => assert.ok(checkLesson(good(), { hsk, spec, second: () => null }).issues.some((x) => x.level === 'error' && /pypinyin недоступен/.test(x.what))));

test('официальное чтение снимает спор о нейтральном тоне, но не прикрывает ошибку', () => {
  const h = { ...hsk, py: new Map([['多少', ['duōshao']], ['朋友', ['péngyou']]]) };
  const say = (w, py) => { const l = good(); l.words.push({ w, py, hsk: 1 }); return checkLesson(l, { hsk: h, spec }).issues.filter((x) => x.where === `слово ${w}` && /слог/.test(x.what)); };
  assert.equal(say('多少', 'duōshao').length, 0);
  assert.equal(say('朋友', 'péngyou').length, 0);
  assert.ok(say('多少', 'duǒshao').some((x) => x.level === 'error'));
});
test('европейская пунктуация в реплике', () => caught((l) => { l.dialogue[0].text = '你想喝茶吗?'; }, /пунктуация/, 'review'));
test('живая речь: верное чтение многозначного иероглифа — спор, чужое — ошибка', () => {
  const lv = (text, py) => pinyinIssues([{ where: 'x', text, py }]).map((i) => i.level);
  assert.deepEqual(lv('我找不着你', 'wǒ zhǎo bu zháo nǐ').filter((l) => l === 'error'), []);
  assert.deepEqual(lv('我教你中文', 'wǒ jiāo nǐ Zhōngwén').filter((l) => l === 'error'), []);
  assert.deepEqual(lv('把这个bug修了', 'bǎ zhège bug xiū le'), []);
  assert.ok(lv('我教你中文', 'wǒ jiāng nǐ Zhōngwén').includes('error'));
});
test('разбор слитного пиньиня', () => {
  assert.deepEqual(syllables('kāfēi'), ['ka1', 'fei1']);
  assert.deepEqual(syllables('xiànzài'), ['xian4', 'zai4']);
  assert.deepEqual(syllables("Xī'ān"), ['xi1', 'an1']);
  assert.deepEqual(syllables('nǎr diǎnr'), ['nar3', 'dianr3']);
  assert.deepEqual(syllables('nǚ’ér'), ['nü3', 'er2']);
  assert.deepEqual(syllables('fángjiān míngē'), ['fang2', 'jian1', 'min2', 'ge1']);
  assert.equal(syllables('xqz'), null);
});
test('разбивка по словарю и формы записи', () => {
  assert.deepEqual(segment('我在银行。', (w) => ['银行'].includes(w)), ['我', '在', '银行']);
  assert.deepEqual(forms('爸爸|爸'), ['爸爸', '爸']);
  assert.deepEqual(forms('有（一）点儿'), ['有点儿', '有一点儿']);
  assert.deepEqual(parseCsv('a,b\n"x, ""y""",2\n'), [{ a: 'x, "y"', b: '2' }]);
});
test('claude: у параллельных запросов разные файлы инструкций', () => {
  const f = ['один', 'два', 'три'].map(systemFile);
  assert.deepEqual(f.map((x) => fs.readFileSync(x, 'utf8')), ['один', 'два', 'три']);
  f.forEach((x) => fs.unlinkSync(x));
});
test('claude: лимит отличается от входа и от временной ошибки, чужие ключи не проходят', () => {
  const lim = classify('Claude usage limit reached|1900000000');
  assert.equal(lim.kind, 'limit'); assert.equal(lim.resumeAt, 1900000000000);
  assert.equal(classify('429 too many requests').kind, 'busy');
  assert.equal(classify('OAuth session expired and could not be refreshed').kind, 'auth');
  assert.deepEqual(Object.keys(cleanEnv({ ANTHROPIC_API_KEY: 'x', CLAUDECODE: '1', CLAUDE_CODE_X: '1', PATH: 'p' })), ['PATH']);
  assert.deepEqual(parseJson('вот:\n```json\n{"a":"он сказал "да" и ушёл"}\n```').repaired, true);
  assert.throws(() => parseJson('извините'), /нет JSON/);
});
