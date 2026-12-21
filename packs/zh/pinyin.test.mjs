import test from 'node:test';
import assert from 'node:assert/strict';
import { syllables, segment, pinyinIssues, byPypinyin, spoken, typedSyllables, mark, phraseSyllables } from './pinyin.mjs';
import { forms, parseCsv } from './build/hsk.mjs';

const lv = (text, py, o) => pinyinIssues([{ where: 'x', text, py }], o).map((i) => i.level);
test('pypinyin действительно отвечает (иначе второй проверки нет)', () => assert.deepEqual(byPypinyin(['你好', '']), [['ni3', 'hao3'], []]));
test('без pypinyin проверка не притворяется успешной', () => assert.deepEqual(lv('你好', 'nǐ hǎo', { second: () => null }), ['error']));
test('верный пиньинь чист, неверный тон и пропущенный слог — ошибка', () => {
  assert.deepEqual(lv('你想喝茶吗？', 'nǐ xiǎng hē chá ma'), []);
  assert.deepEqual(lv('你想喝茶吗？', 'nǐ xiǎng hē chā ma'), ['error']);
  assert.deepEqual(lv('你想喝茶吗？', 'nǐ xiǎng hē ma'), ['error']);
});
test('верное чтение многозначного иероглифа — спор, чужое — ошибка', () => {
  assert.ok(!lv('我找不着你', 'wǒ zhǎo bu zháo nǐ').includes('error'));
  assert.ok(!lv('我教你中文', 'wǒ jiāo nǐ Zhōngwén').includes('error'));
  assert.deepEqual(lv('把这个bug修了', 'bǎ zhège bug xiū le'), []);
  assert.ok(lv('我教你中文', 'wǒ jiāng nǐ Zhōngwén').includes('error'));
});
test('официальное чтение снимает спор, но не прикрывает ошибку', () => {
  const official = new Map([['多少', ['duōshao']], ['朋友', ['péngyou']]]);
  assert.deepEqual(lv('多少', 'duōshao', { official }), []); assert.deepEqual(lv('朋友', 'péngyou', { official }), []);
  assert.deepEqual(lv('多少', 'duǒshao', { official }), ['error']);
});
test('разбор слитного пиньиня', () => {
  const T = { kāfēi: ['ka1', 'fei1'], xiànzài: ['xian4', 'zai4'], "Xī'ān": ['xi1', 'an1'], 'nǎr diǎnr': ['nar3', 'dianr3'], 'nǚ’ér': ['nü3', 'er2'], 'fángjiān míngē': ['fang2', 'jian1', 'min2', 'ge1'] };
  for (const [k, v] of Object.entries(T)) assert.deepEqual(syllables(k), v);
  assert.equal(syllables('xqz'), null);
});
test('знаки тонов ставятся по правилам и читаются обратно', () => {
  for (const [a, b] of [['hao3', 'hǎo'], ['lü4', 'lǜ'], ['liu4', 'liù'], ['gui4', 'guì'], ['dou1', 'dōu'], ['xue2', 'xué'], ['ma5', 'ma'], ['nü3', 'nǚ']]) { assert.equal(mark(a), b); assert.deepEqual(syllables(b), [a]); }
});
test('как звучит: 不, 一, два третьих тона, эризация, латиница', () => {
  const s = (t, p) => spoken(t, p).map((x) => x.latin ?? x).join(' ');
  assert.equal(s('不客气', 'bù kèqi'), 'bu2 ke4 qi5');
  assert.equal(s('我不想去', 'wǒ bù xiǎng qù'), 'wo3 bu4 xiang3 qu4');
  assert.equal(s('一个，一杯，一样', 'yī gè yī bēi yīyàng'), 'yi2 ge4 , yi4 bei1 , yi2 yang4');
  assert.equal(s('看一看', 'kàn yī kàn'), 'kan4 yi5 kan4');
  assert.equal(s('十一点', 'shíyī diǎn'), 'shi2 yi1 dian3');
  assert.equal(s('你好！', 'nǐ hǎo'), 'ni2 hao3 !');
  assert.equal(s('哪儿有？', 'nǎr yǒu'), 'nar2 you3 ?');
  assert.equal(s('有bug。', 'yǒu bug'), 'you3 bug .');
  assert.throws(() => spoken('你好', 'nǐ'));
  assert.equal(phraseSyllables('有bug', 'yǒu bug').length, 1);
});
test('ввод пиньиня: цифрами, знаками, без тонов, с v', () => {
  for (const x of ['ni3hao3', 'ni3 hao3', 'nǐ hǎo', 'NǏHǍO']) assert.deepEqual(typedSyllables(x), ['ni3', 'hao3'], x);
  assert.deepEqual(typedSyllables('nihao'), ['ni5', 'hao5']); assert.deepEqual(typedSyllables('nv3 er2'), ['nü3', 'er2']); assert.deepEqual(typedSyllables(''), []);
});
test('разбивка по словарю и формы записи', () => {
  assert.deepEqual(segment('我在银行。', (w) => ['银行'].includes(w)), ['我', '在', '银行']);
  assert.deepEqual(forms('爸爸|爸'), ['爸爸', '爸']); assert.deepEqual(forms('有（一）点儿'), ['有点儿', '有一点儿']);
  assert.deepEqual(parseCsv('a,b\n"x, ""y""",2\n'), [{ a: 'x, "y"', b: '2' }]);
});
