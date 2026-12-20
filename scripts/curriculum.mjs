// План курса: content/zh/curriculum.json.   node scripts/curriculum.mjs [--fresh]
// Claude предлагает, программа проверяет: каждое слово HSK 1–4 стоит ровно в одном дне, каждая строка официальной
// грамматики либо разобрана в уроке, либо явно отложена с причиной. Ответы кэшируются, повторный запуск продолжает с места.

import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, DATA_DIR } from '../probes/content/claude.mjs';
import { parseCsv, forms, loadHsk } from '../probes/content/hsk.mjs';

const OUT = 'content/zh/curriculum.json', CACHE = path.join(DATA_DIR, 'curriculum');
fs.mkdirSync(CACHE, { recursive: true });
if (process.argv.includes('--fresh')) for (const f of fs.readdirSync(CACHE)) fs.unlinkSync(path.join(CACHE, f));
export const BLOCKS = [{ level: 1, from: 1, to: 14 }, { level: 2, from: 15, to: 22 }, { level: 3, from: 23, to: 40 }, { level: 4, from: 41, to: 70 }];
const JSON_ONLY = 'Отвечай только валидным JSON, без пояснений и markdown. Внутри строк вместо прямых кавычек ставь «».';

async function step(name, system, user, check, tries = 3) {
  const file = path.join(CACHE, name + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  let note = '';
  for (let k = 1; ; k++) {
    try {
      const r = await askClaude({ system: system + '\n' + JSON_ONLY, user: user + note, model: 'opus' });
      const { json } = parseJson(r.text);
      const bad = check(json);
      console.log(`${name}: ${Math.round(r.ms / 1000)} с, ${r.usage?.output_tokens} токенов, замечаний ${bad.length}`, bad.slice(0, 4).join(' | '));
      if (!bad.length || k === tries) { json._issues = bad; fs.writeFileSync(file, JSON.stringify(json)); return json; }
      note = `\n\nПрошлый ответ отклонён проверкой, исправь и пришли целиком:\n${bad.slice(0, 40).join('\n')}`;
    } catch (e) {
      if (e.kind === 'limit') { console.log(e.message, 'Продолжить после сброса:', new Date(e.resumeAt).toLocaleString('ru')); process.exit(2); }
      if (e.kind === 'auth' || k === tries) throw e;
      console.log(name, 'повтор:', e.message);
    }
  }
}

// ---- Данные ------------------------------------------------------------------------
const words = new Map(); // слово → { w, py: [чтения], level }
for (const r of parseCsv(fs.readFileSync(path.join(DATA_DIR, 'hsk/bezlant/all.csv'), 'utf8'))) {
  const level = Number(r.level[0]); if (level > 4) continue;
  const w = forms(r.simplified)[0], old = words.get(w);
  if (old) { old.level = Math.min(old.level, level); if (!old.py.includes(r.pinyin)) old.py.push(r.pinyin); } else words.set(w, { w, py: [r.pinyin], level });
}
const grammar = {}; { let L = 0; fs.readFileSync(path.join(DATA_DIR, 'hsk/grammar-1-4.txt'), 'utf8').split('\n').forEach((l) => { if (/^HSK（.级）语法/.test(l)) { L++; grammar[L] = []; } else if (l.trim()) grammar[L].push(l.trim()); }); }

// ---- 1. Каркас ----------------------------------------------------------------------
const skeleton = await step('1-skeleton',
  `Ты методист китайского для взрослых русскоязычных, автор курсов под бытовую речь. Ученик: Рамин, разработчик, начинает с нуля, занимается 45 минут в день, цель: уверенно жить и общаться в Китае в быту.
Составь каркас курса из 70 уроков. Урок длится 2 дня, у каждого дня своя сцена-диалог: второй день продолжает или меняет ситуацию первого.
Блоки: уроки 1–14 это HSK 1, 15–22 HSK 2, 23–40 HSK 3, 41–70 HSK 4. Ситуации возвращаются по спирали на новом уровне, без повтора одной и той же сцены.
Обязательно покрыть: знакомство, числа и деньги, магазин, еда и кафе, транспорт и такси, дорога и направления, время и планы, погода, жильё и аренда, врач и аптека, работа, телефон и мессенджеры, просьбы и жалобы, поход в гости, путешествие. Добавь другое нужное в быту: доставка, банк, почта и посылки, спорт, учёба, праздники, ремонт, полиция и потерянные вещи, чувства, новости.
Постоянные герои: Ван Лэй (王雷), Анна (安娜) и ещё 3–5 человек, которых ты придумаешь. Уроки складываются в лёгкую сквозную историю.
Ещё дай everyday: 60–80 бытовых слов современного Китая, которых нет в HSK 1–4, но без которых неудобно жить (微信, 支付宝, 二维码, 押金 и подобные), с номером урока, где слово уместно.`,
  `Схема: {"cast":[{"name":"王雷","py":"Wáng Léi","ru":"Ван Лэй","who":"кто это, по-русски"}],"lessons":[{"n":1,"title":"по-русски, коротко","topic":"одна из тем списка","days":[{"title":"","scene":"1 предложение: кто, где, чего хочет"},{"title":"","scene":""}]}],"everyday":[{"w":"微信","py":"Wēixìn","ru":"WeChat","lesson":5}]}`,
  (j) => {
    const b = []; if (j.lessons?.length !== 70) b.push(`уроков ${j.lessons?.length}, нужно 70`);
    j.lessons?.forEach((l, i) => { if (l.n !== i + 1) b.push(`урок ${i + 1}: номер ${l.n}`); if (l.days?.length !== 2 || l.days.some((d) => !d.scene)) b.push(`урок ${l.n}: нужно 2 дня со сценами`); });
    const dup = (j.everyday || []).filter((e) => words.has(e.w)); // совпадения с HSK отбросит сборка
    if ((j.everyday || []).length - dup.length < 50) b.push(`everyday ${j.everyday?.length}, нужно 60–80`);
    return b;
  });
const days = (b) => skeleton.lessons.filter((l) => l.n >= b.from && l.n <= b.to).flatMap((l) => l.days.map((d, i) => ({ id: `${l.n}.${i + 1}`, text: `${l.n}.${i + 1} ${l.title}: ${d.title}. ${d.scene}` })));

// ---- 2. Грамматика по дням ------------------------------------------------------------
const gram = await Promise.all(BLOCKS.map((b) => step(`2-grammar-${b.level}`,
  `Ты методист китайского для русскоязычных. Разложи официальную грамматику HSK ${b.level} по дням курса.
Вход: дни курса и пронумерованные строки официальной программы. Сделай из строк учебные конструкции (point): одна понятная вещь, которую можно объяснить за 5 минут и показать в диалоге.
Правила: каждая строка попадает либо в lines какой-то конструкции, либо в skip с причиной (заголовок раздела, термин без содержания, простой список слов, которые учатся как лексика). Ничего не теряй молча. От простого к сложному, каждая опирается на пройденное. 1–3 конструкции на день, пустых дней не больше ${b.level === 4 ? 6 : 2}. Конструкция подходит к сцене дня.
id вида g${b.level}-01 по порядку.`,
  `ДНИ:\n${days(b).map((d) => d.text).join('\n')}\n\nСТРОКИ:\n${grammar[b.level].map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\nСхема: {"points":[{"id":"g${b.level}-01","day":"${b.from}.1","pattern":"想 + глагол","ru":"хотеть что-то сделать","example":"我想喝茶。","lines":[12,13]}],"skip":[{"lines":[1,2],"why":"заголовок"}]}`,
  (j) => {
    const bad = [], ids = new Set(days(b).map((d) => d.id)), seen = new Set(), N = grammar[b.level].length, per = {};
    for (const p of j.points || []) { if (!ids.has(p.day)) bad.push(`${p.id}: нет дня ${p.day}`); if (!/\p{Script=Han}/u.test(p.example || '')) bad.push(`${p.id}: нет примера`); (p.lines || []).forEach((x) => seen.add(x)); per[p.day] = (per[p.day] || 0) + 1; }
    (j.skip || []).forEach((s) => s.lines.forEach((x) => seen.add(x)));
    for (let i = 1; i <= N; i++) if (!seen.has(i)) bad.push(`строка ${i} «${grammar[b.level][i - 1]}» потеряна`);
    Object.entries(per).filter(([, n]) => n > 4).forEach(([d, n]) => bad.push(`день ${d}: ${n} конструкций, многовато`));
    return bad;
  })));

// Номера и порядок задаёт программа, а не модель.
const dayNo = (d) => { const [a, b] = d.split('.').map(Number); return a * 2 + b; };
gram.forEach((g, i) => { g.points.sort((a, b) => dayNo(a.day) - dayNo(b.day)); g.points.forEach((p, k) => { p.hsk = i + 1; p.id = `g${i + 1}-${String(k + 1).padStart(2, '0')}`; }); });

// ---- 3. Слова по дням -----------------------------------------------------------------
const lex = await Promise.all(BLOCKS.map((b, i) => {
  const list = [...words.values()].filter((w) => w.level === b.level).map((w) => w.w), D = days(b), mean = list.length / D.length;
  const lo = Math.floor(mean * 0.6), hi = Math.ceil(mean * 1.45);
  return step(`3-words-${b.level}`,
    `Ты методист китайского. Разложи все слова HSK ${b.level} по дням курса. Каждое слово ровно в одном дне, ни одного лишнего и ни одного потерянного. На день ${lo}–${hi} слов${b.level === 1 ? ' (первые четыре дня ближе к нижней границе)' : ''}. Слово ставь туда, где оно естественно в сцене или нужно для грамматики дня: служебные слова вместе с их конструкцией, числительные и счётные слова раньше денег и дат, слово не позже дня, где без него сцена не работает.`,
    `ДНИ:\n${D.map((d) => `${d.text} Грамматика: ${gram[i].points.filter((p) => p.day === d.id).map((p) => p.pattern).join('; ') || 'повторение'}`).join('\n')}\n\nСЛОВА (${list.length}):\n${list.join(' ')}\n\nСхема: {"days":{"${D[0].id}":["слово"]}}`,
    (j) => {
      const bad = [], want = new Set(list), seen = new Map(), ids = new Set(D.map((d) => d.id));
      for (const [d, ws] of Object.entries(j.days || {})) { if (!ids.has(d)) bad.push(`нет дня ${d}`); ws.forEach((w) => { if (!want.has(w)) bad.push(`«${w}» нет в списке`); else if (seen.has(w)) bad.push(`«${w}» дважды: ${seen.get(w)} и ${d}`); else seen.set(w, d); }); }
      const lost = list.filter((w) => !seen.has(w)); if (lost.length) bad.unshift('потеряны: ' + lost.join(' '));
      D.forEach((d) => { const n = j.days?.[d.id]?.length || 0; if (n < lo - 2 || n > hi + 2) bad.push(`день ${d.id}: ${n} слов, нужно ${lo}–${hi}`); });
      return bad;
    });
}));

// ---- Сборка. Остатки после трёх попыток чинит программа и помечает auto ---------------
const level = (n) => BLOCKS.find((b) => n >= b.from && n <= b.to).level, hsk = loadHsk();
const place = new Map(), auto = new Set();
BLOCKS.forEach((b, i) => {
  const ids = days(b).map((d) => d.id), load = Object.fromEntries(ids.map((d) => [d, 0]));
  for (const d of ids) for (const w of lex[i].days[d] || []) if (words.get(w)?.level === b.level && !place.has(w)) { place.set(w, d); load[d]++; }
  for (const w of words.values()) if (w.level === b.level && !place.has(w.w)) { const d = ids.reduce((a, c) => (load[c] < load[a] ? c : a)); place.set(w.w, d); load[d]++; auto.add(w.w); }
});
const points = gram.flatMap((g) => g.points);
const lessons = skeleton.lessons.map((l) => ({
  n: l.n, hsk: level(l.n), title: l.title, topic: l.topic,
  days: l.days.map((d, i) => {
    const id = `${l.n}.${i + 1}`;
    return { id, title: d.title, scene: d.scene, words: [...place].filter(([, x]) => x === id).map(([w]) => ({ w, py: words.get(w).py.join(' / '), hsk: words.get(w).level, ...(auto.has(w) ? { auto: true } : {}) })), grammar: points.filter((p) => p.day === id).map((p) => p.id) };
  }),
  everyday: skeleton.everyday.filter((e) => e.lesson === l.n && !words.has(e.w)).map(({ w, py, ru }) => ({ w, py, ru, hsk: hsk.exam.get(w) ?? null })),
}));
// ---- 4. Примеры к грамматике только из пройденных слов ---------------------------------
const names = new Set(skeleton.cast.flatMap((c) => [c.name, c.name.slice(-2)])), bonus = new Map(skeleton.everyday.map((e) => [e.w, e.lesson * 2 + 1]));
const all = [...new Set([...words.keys(), ...names, ...bonus.keys()])].sort((x, y) => y.length - x.length);
const when = (w) => (names.has(w) ? 0 : place.has(w) ? dayNo(place.get(w)) : bonus.get(w) ?? Infinity);
/** Слова примера с днём появления. Составное (我们 = 我 + 们) считается по частям, если они известны раньше. */
function cut(t) {
  const out = [];
  for (let i = 0; i < t.length;) {
    if (!/\p{Script=Han}/u.test(t[i])) { i++; continue; }
    const w = all.find((x) => t.startsWith(x, i)) || t[i], parts = w.length > 1 ? Math.max(...[...w].map(when)) : Infinity;
    out.push({ w, day: Math.min(when(w), parts) }); i += w.length;
  }
  return out;
}
const lateIn = (p) => cut(p.example).filter((x) => x.day > dayNo(p.day)).map((x) => x.w);
await Promise.all(BLOCKS.map(async (b, i) => {
  const file = path.join(CACHE, `4-examples-${b.level}.json`), done = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const use = () => gram[i].points.forEach((p) => { if (done[p.id]) p.example = done[p.id]; });
  use();
  const before = [...place].filter(([, d]) => dayNo(d) < b.from * 2 + 1).map(([w]) => w);
  for (let k = 1; k <= 4; k++) {
    const todo = gram[i].points.filter((p) => lateIn(p).length); if (!todo.length) break;
    const r = await askClaude({ model: 'opus', system: `Ты носитель путунхуа и методист. Для каждой конструкции напиши один короткий естественный пример (4–14 иероглифов), который ясно её показывает. Можно использовать ТОЛЬКО слова, введённые не позже дня этой конструкции, и имена ${[...names].join(' ')}. Фраза должна звучать так, как говорят в жизни.\n${JSON_ONLY}`,
      user: `ИЗВЕСТНО ДО БЛОКА: ${before.join(' ') || 'ничего'}\n\nСЛОВА ПО ДНЯМ:\n${days(b).map((d) => `${d.id}: ${[...place].filter(([, x]) => x === d.id).map(([w]) => w).join(' ')}`).join('\n')}\n\nКОНСТРУКЦИИ:\n${todo.map((p) => `${p.id} | день ${p.day} | ${p.pattern} (${p.ru}) | прошлый пример «${p.example}» не годится, рано: ${lateIn(p).join(' ')}`).join('\n')}\n\nСхема: {"g${b.level}-01":"пример"}` });
    const j = parseJson(r.text).json, was = todo.length;
    for (const p of todo) if (/\p{Script=Han}/u.test(j[p.id] || '') && lateIn({ ...p, example: j[p.id] }).length <= lateIn(p).length) done[p.id] = j[p.id];
    use(); fs.writeFileSync(file, JSON.stringify(done));
    console.log(`4-examples-${b.level}, попытка ${k}: было ${was}, осталось ${gram[i].points.filter((p) => lateIn(p).length).length}, ${Math.round(r.ms / 1000)} с`);
  }
}));

// На что опирается урок: более ранние уроки, чьи слова входят в примеры его грамматики. Считается, а не придумывается.
const late = points.filter((p) => lateIn(p).length).map((p) => `${p.id} (день ${p.day}) «${p.example}»: рано ${lateIn(p).join(' ')}`);
for (const l of lessons) {
  const from = new Set(points.filter((p) => Number(p.day.split('.')[0]) === l.n).flatMap((p) => cut(p.example)).filter((x) => place.has(x.w)).map((x) => Number(place.get(x.w).split('.')[0])).filter((n) => n < l.n));
  l.reliesOn = [...from].sort((x, y) => x - y);
}
const plan = { version: 1, source: 'HSK 考试大纲, 2025-11, уровни 1–4', pace: { daysPerLesson: 2, minutesPerDay: 45 }, cast: skeleton.cast, grammar: points.map(({ id, day, hsk: h, pattern, ru, example, lines }) => ({ id, day, hsk: h, pattern, ru, example, official: lines.map((x) => grammar[h][x - 1]) })), deferred: gram.flatMap((g, i) => g.skip.map((s) => ({ hsk: i + 1, why: s.why, official: s.lines.map((x) => grammar[i + 1][x - 1]) }))), lessons };
fs.writeFileSync(OUT, JSON.stringify(plan, null, 1) + '\n');
console.log('уроков', lessons.length, 'слов', place.size, 'из', words.size, 'расставлено программой', auto.size, '| конструкций', points.length, '| бытовых', lessons.reduce((a, l) => a + l.everyday.length, 0), '| примеры со словами из будущих уроков', late.length);
late.slice(0, 15).forEach((x) => console.log('  ', x));
