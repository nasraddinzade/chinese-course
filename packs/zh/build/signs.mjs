// Иероглифы курса: порядок, части, подсказки для запоминания.   node packs/zh/build/signs.mjs
// Порядок задан здесь: по пять знаков, сначала картинки, потом то, что из них складывается. Состав берём из makemeahanzi, а не из головы модели.
// Итог: content/zh/signs.json (русский) и content/zh/i18n/<язык>/signs.json.
import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, ClaudeError } from '../../../engine/claude.mjs';
import { DATA_DIR } from '../../../engine/paths.mjs';
import { runJobs } from '../../../engine/jobs.mjs';
import { CYR } from '../localize.mjs';

export const ORDER = ['人口女子好', '日是你我马', '吗呢叫他她', '不一二三十', '中国文字学', '大太小少多', '的了在有没', '这那哪里个', '水茶吃喝饭', '钱块几元买', '四五六七八', '九百两千半', '手机码付扫', '看见听说话', '去来到走进', '上下前后外', '门开车店东', '今天明月点', '早晚午时分', '朋友谢请们', '要想会能可', '冷热雨雪衣', '家房新贵书', '和都很真也'];
const PY = '人rén口kǒu女nǚ子zǐ好hǎo日rì是shì你nǐ我wǒ马mǎ吗ma呢ne叫jiào他tā她tā不bù一yī二èr三sān十shí中zhōng国guó文wén字zì学xué大dà太tài小xiǎo少shǎo多duō的de了le在zài有yǒu没méi这zhè那nà哪nǎ里lǐ个gè水shuǐ茶chá吃chī喝hē饭fàn钱qián块kuài几jǐ元yuán买mǎi四sì五wǔ六liù七qī八bā九jiǔ百bǎi两liǎng千qiān半bàn手shǒu机jī码mǎ付fù扫sǎo看kàn见jiàn听tīng说shuō话huà去qù来lái到dào走zǒu进jìn上shàng下xià前qián后hòu外wài门mén开kāi车chē店diàn东dōng今jīn天tiān明míng月yuè点diǎn早zǎo晚wǎn午wǔ时shí分fēn朋péng友yǒu谢xiè请qǐng们men要yào想xiǎng会huì能néng可kě冷lěng热rè雨yǔ雪xuě衣yī家jiā房fáng新xīn贵guì书shū和hé都dōu很hěn真zhēn也yě';
const py = Object.fromEntries([...PY.matchAll(/(\p{Script=Han})([^\p{Script=Han}]+)/gu)].map((m) => [m[1], m[2]]));
const W = path.join(DATA_DIR, 'signs'), SRC = 'https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt';
if (!fs.existsSync(path.join(W, 'dictionary.txt'))) { fs.mkdirSync(W, { recursive: true }); const r = await fetch(SRC); if (!r.ok) throw new Error(`makemeahanzi: ${r.status}`); fs.writeFileSync(path.join(W, 'dictionary.txt'), await r.text()); }
const dict = new Map(fs.readFileSync(path.join(W, 'dictionary.txt'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((d) => [d.character, d]));
/** Листья состава с их местом в дереве: ⿱⿱⺍冖子 → ⺍ [0,0], 冖 [0,1], 子 [1]. Неизвестная часть «？» тоже занимает место. */
export function leavesOf(decomposition) {
  const s = [...String(decomposition || '')], out = []; let i = 0;
  (function read(at) { const x = s[i++]; if (x === undefined) return; const n = /[⿲⿳]/u.test(x) ? 3 : /[⿰-⿻]/u.test(x) ? 2 : 0; if (!n) { out.push({ c: x, at }); return; } for (let k = 0; k < n; k++) read([...at, k]); })([]);
  return out;
}
/** Для каждой черты: номер листа, к которому она относится, или -1. */
export const strokeParts = (d) => { const leaves = leavesOf(d.decomposition); return (d.matches || []).map((m) => (m ? leaves.findIndex((l) => l.at.length && l.at.every((x, k) => m[k] === x)) : -1)); };
const hanOf = (s) => [...String(s).matchAll(/[\p{Script=Han}\u2E80-\u2FDF]/gu)].map((m) => m[0]), drawn = (c) => fs.existsSync(`node_modules/hanzi-writer-data/${c}.json`);
/** Части знака на два уровня вглубь: их можно называть в подсказке, других нельзя. */
function partsOf(c) { const top = hanOf(dict.get(c)?.decomposition).filter((x) => x !== c && x !== '？'); return new Set([...top, ...top.flatMap((x) => hanOf(dict.get(x)?.decomposition))].filter((x) => x !== c && x !== '？')); }

const LANGS = ['ru', 'az', 'en'], RULES = `Ты придумываешь подсказки, чтобы взрослый новичок запомнил китайские иероглифы. Он никогда их не учил, ему трудно, ему 5 знаков в день. Пишешь на трёх языках: русский, азербайджанский (живая норма Баку, латиница с ə ğ ı ö ü ç ş, без турецких слов), английский.
Для каждого знака:
- mean: значение, 1–3 слова; у служебных знаков коротко, что делает.
- parts: из чего состоит, 1–3 части. ТОЛЬКО из списка «части» этого знака. Название части — что она изображает или значит (氵 «вода», 讠 «речь», 口 «рот»). Если знак — цельная картинка или часть ничего не значит, parts пустой.
- story: 1–2 коротких живых предложения, которые связывают вид знака со значением, чтобы картинка осталась в голове. Опирайся на части или на то, на что знак похож. Если это настоящая история знака, можно так и сказать. Если это просто выдумка для памяти, начни с «Представьте» (az «Təsəvvür edin», en “Picture”). Не выдавай выдумку за историю. Можно с юмором, без пошлости и стереотипов.
- У звукового знака (часть подсказывает звук) скажи об этом в story одной фразой: «справа 马, она подсказывает звук».
- like: 2–3 других иероглифа, с которыми новичок может его перепутать по виду. Настоящие отдельные знаки, упрощённые.
story на трёх языках не дословный перевод, но об одном и том же образе. Иероглифы и части внутри story во всех языках одни и те же. Пиньинь в story не пиши.
Только JSON: {"signs":[{"c":"","ru":{"mean":"","story":""},"az":{"mean":"","story":""},"en":{"mean":"","story":""},"parts":[{"c":"","ru":"","az":"","en":""}],"like":["",""]}]}`;
function check(want, list) {
  const bad = [], got = new Map((list || []).map((s) => [s.c, s]));
  for (const c of want) {
    const s = got.get(c), add = (m) => bad.push(`${c}: ${m}`); if (!s) { add('нет записи'); continue; } const allowed = partsOf(c), bags = LANGS.map((g) => hanOf(s[g]?.story).sort().join(''));
    for (const g of LANGS) { const m = s[g]?.mean, t = s[g]?.story; if (!m || !t) { add(`${g}: пусто`); continue; } if (m.length > 48) add(`${g}: mean длинно`); if (t.length < 25 || t.length > 260) add(`${g}: story ${t.length} знаков, нужно 25–260`); if (g !== 'ru' && CYR.test(m + t)) add(`${g}: кириллица`); if (g === 'ru' && !CYR.test(t)) add('ru: не по-русски'); }
    if (new Set(bags).size > 1) add(`иероглифы в story отличаются: ${bags.join(' / ')}`);
    for (const x of hanOf(s.ru?.story)) if (x !== c && !allowed.has(x)) add(`в story знак ${x}, его нет среди частей`);
    for (const p of s.parts || []) { if (!allowed.has(p.c)) add(`части ${p.c} нет в знаке (есть: ${[...allowed].join(' ') || 'нет'})`); for (const g of LANGS) if (!p[g] || (g !== 'ru' && CYR.test(p[g]))) add(`часть ${p.c}: нет названия ${g}`); }
    if ((s.like || []).length < 2) add('like: нужно 2–3'); for (const x of s.like || []) if ([...x].length !== 1 || x === c || !drawn(x)) add(`like: ${x} не подходит`);
  }
  return bad;
}
const ask = async (s, u) => { const r = await askClaude({ system: s, user: u, model: 'opus' }); try { return parseJson(r.text).json; } catch (e) { throw new ClaudeError('json', e.message); } };
async function batch(chars, id) {
  const file = path.join(W, `batch-${id}.json`); if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const facts = [...chars].map((c) => { const d = dict.get(c); return JSON.stringify({ c, pinyin: py[c], словарь: d.definition, состав: d.decomposition, части: [...partsOf(c)].join(' '), происхождение: d.etymology }); }).join('\n');
  const merge = (a, b) => { const m = new Map((a || []).map((s) => [s.c, s])); for (const s of b || []) if (chars.includes(s.c)) m.set(s.c, s); return [...m.values()]; };
  let list = (await ask(RULES, facts)).signs, bad = check([...chars], list);
  for (let k = 0; bad.length && k < 4; k++) { list = merge(list, (await ask(`${RULES}\nИсправь только знаки с замечаниями, верни их целиком.`, `${facts}\n\nСЕЙЧАС:\n${JSON.stringify(list)}\n\nЗАМЕЧАНИЯ:\n${bad.join('\n')}`)).signs); bad = check([...chars], list); }
  const rev = await ask(`Ты строгий редактор: китаист, носитель русского, азербайджанского и английского. Проверь подсказки. Ищи настоящие ошибки: неверное значение; выдумка, выданная за историю знака; звуковая часть названа неверно; часть названа не тем, что она есть; калька или опечатка; подсказка, которая не помогает запомнить вид. Хорошее не трогай.\n${RULES}\nВерни только исправленные знаки целиком; если всё хорошо, {"signs":[]}.`, `${facts}\n\nПОДСКАЗКИ:\n${JSON.stringify(list)}`);
  let fixed = 0; for (const s of rev.signs || []) { const next = merge(list, [s]); if (check([...chars], next).length <= bad.length) { list = next; fixed++; } } bad = check([...chars], list); if (bad.length) throw new Error(bad.slice(0, 4).join('; '));
  fs.writeFileSync(file, JSON.stringify(list, null, 1)); console.log(`${id}: ${[...chars].join('')}, редактор поправил ${fixed}`); return list;
}
if (process.argv[1]?.endsWith('signs.mjs')) {
  const all = ORDER.join(''); if (new Set(all).size !== all.length) throw new Error('знак повторяется'); for (const c of all) { if (!py[c] || !dict.has(c) || !drawn(c)) throw new Error(`нет данных: ${c}`); }
  const jobs = Array.from({ length: ORDER.length / 2 }, (_, i) => ({ id: String(i + 1), run: () => batch(ORDER[i * 2] + ORDER[i * 2 + 1], i + 1) })), { done, failed } = await runJobs(jobs, { parallel: Number(process.env.PARALLEL) || 8 });
  for (const [id, e] of failed) console.log('НЕ ГОТОВ', id, e.message); if (failed.size) process.exit(1);
  // Ручные правки подсказок: content/zh/signs-fixes.json
  const fixes = JSON.parse(fs.readFileSync('content/zh/signs-fixes.json', 'utf8')), by = new Map([...done.values()].flat().map((s) => [s.c, s])), tr = { az: {}, en: {} };
  const out = ORDER.flatMap((b, n) => [...b].map((c) => { const s = by.get(c), d = dict.get(c); for (const g of LANGS) if (fixes[c]) s[g].story = fixes[c][g]; for (const g of ['az', 'en']) { tr[g][`${c}|${s.ru.mean}`] = s[g].mean; tr[g][s.ru.story] = s[g].story; for (const p of s.parts || []) tr[g][`${p.c}|${p.ru}`] = p[g]; }
    // Какая черта к какой части относится: для раскраски
    const top = leavesOf(d.decomposition).map((l) => l.c), split = strokeParts(d); return { c, py: py[c], ru: s.ru.mean, story: s.ru.story, set: n + 1, parts: (s.parts || []).map((p) => ({ c: p.c, ru: p.ru, at: top.indexOf(p.c) })), split, like: s.like }; }));
  fs.writeFileSync('content/zh/signs.json', JSON.stringify({ source: 'Порядок черт: hanzi-writer-data (Arphic Public License). Состав знаков: makemeahanzi (LGPL).', signs: out }, null, 1) + '\n'); for (const g of ['az', 'en']) fs.writeFileSync(`content/zh/i18n/${g}/signs.json`, JSON.stringify(tr[g], null, 1) + '\n'); console.log(`готово знаков ${out.length}`);
}
