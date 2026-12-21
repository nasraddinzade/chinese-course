// Банк тренажёра тонов: слоги, пары и слова, которые отличаются только тоном. Звук — записи живых людей (audio-cmn, CC BY-SA 4.0).
//   node packs/zh/build/tones.mjs
import fs from 'node:fs';
import { syllables } from '../pinyin.mjs';

const BASES = 'ma yi tang da fei shi hao guo ba bao bi chi chu deng fan fu ge hua ji jia jie ke li liu mi pao qi qian qing tu wan wei wu xi xiang xie yan you yu zhi zhu'.split(' ');
const M = (...a) => a.map((s) => { const [w, py, ru] = s.split('|'); return { w, py, ru }; });
const MINIMAL = [
  M('买|mǎi|покупать', '卖|mài|продавать'), M('妈|mā|мама', '马|mǎ|лошадь', '骂|mà|ругать'), M('汤|tāng|суп', '糖|táng|сахар'), M('水|shuǐ|вода', '睡|shuì|спать'),
  M('睡觉|shuìjiào|спать', '水饺|shuǐjiǎo|пельмени'), M('眼镜|yǎnjìng|очки', '眼睛|yǎnjing|глаза'), M('鱼|yú|рыба', '雨|yǔ|дождь', '玉|yù|нефрит'), M('四|sì|четыре', '死|sǐ|умирать'),
  M('花|huā|цветок', '画|huà|рисовать', '滑|huá|скользкий'), M('烟|yān|дым, сигарета', '盐|yán|соль', '眼|yǎn|глаз'), M('杯子|bēizi|чашка', '被子|bèizi|одеяло'), M('那里|nàlǐ|там', '哪里|nǎlǐ|где'),
  M('猫|māo|кошка', '毛|máo|шерсть, мао', '帽|mào|шапка'), M('有|yǒu|есть, иметь', '又|yòu|опять', '油|yóu|масло'), M('七|qī|семь', '骑|qí|ехать верхом', '起|qǐ|вставать', '气|qì|воздух, злиться'),
  M('一|yī|один', '姨|yí|тётя', '椅|yǐ|стул', '亿|yì|сто миллионов'), M('老师|lǎoshī|учитель', '老实|lǎoshi|честный'), M('教室|jiàoshì|класс', '教师|jiàoshī|преподаватель'), M('北京|Běijīng|Пекин', '背景|bèijǐng|фон'),
  M('同意|tóngyì|соглашаться', '统一|tǒngyī|единый'), M('通知|tōngzhī|извещение', '同志|tóngzhì|товарищ'), M('练习|liànxí|упражняться', '联系|liánxì|связываться'), M('时间|shíjiān|время', '实践|shíjiàn|практика'),
  M('公里|gōnglǐ|километр', '公历|gōnglì|григорианский календарь'), M('书|shū|книга', '熟|shú|спелый, знакомый', '树|shù|дерево'), M('家|jiā|дом', '假|jiǎ|поддельный', '价|jià|цена'), M('问|wèn|спрашивать', '吻|wěn|поцелуй', '闻|wén|нюхать'),
  M('主意|zhǔyi|идея', '注意|zhùyì|внимание'), M('大姐|dàjiě|старшая сестра', '大街|dàjiē|большая улица'), M('会议|huìyì|совещание', '回忆|huíyì|воспоминание'), M('包|bāo|сумка', '饱|bǎo|сытый', '抱|bào|обнимать'),
];
const plan = JSON.parse(fs.readFileSync('content/zh/curriculum.json', 'utf8')), count = {}, pairs = [];
// Пары берём из слов самого курса, чтобы тренировка заодно работала на словарь. На каждое сочетание тонов до десяти слов.
for (const l of plan.lessons) for (const d of l.days) for (const w of d.words) {
  if (!/^\p{Script=Han}{2}$/u.test(w.w) || /[一不儿]/.test(w.w)) continue;
  const s = syllables(w.py); if (s?.length !== 2) continue;
  if (s[0].endsWith('3') && s[1].endsWith('3')) s[0] = s[0].replace('3', '2'); // звучит вторым
  const k = s.map((x) => x.at(-1)).join(''); if ((count[k] = (count[k] || 0) + 1) > 10) continue;
  pairs.push({ w: w.w, py: w.py, syl: s });
}
fs.writeFileSync('content/zh/tones.json', JSON.stringify({ source: 'Слоги: Chen Wang, слова: Yue Tan, проект audio-cmn, CC BY-SA 4.0', bases: BASES, pairs, minimal: MINIMAL }, null, 1) + '\n');
console.log('слогов', BASES.length * 4, 'пар', pairs.length, 'похожих', MINIMAL.length, count);
