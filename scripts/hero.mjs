// Третий шаг плана: история про путешественника-разработчика, а не про сотрудницу китайской фирмы.
//   node scripts/hero.mjs   (после curriculum.mjs и real-speech.mjs)
// Слова и грамматика по дням остаются на местах, меняются герой, сцены, живые ответы, надписи и тонкости.
import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, DATA_DIR } from '../probes/content/claude.mjs';
import { han, pinyinIssues } from '../probes/content/check.mjs';
import { loadHsk } from '../probes/content/hsk.mjs';

const CACHE = path.join(DATA_DIR, 'curriculum'), NOTES = 'research_notes/Жизнь в Китае для иностранца/';
const JSON_ONLY = 'Отвечай только валидным JSON, без пояснений и markdown. Внутри строк вместо прямых кавычек ставь «».';
const plan = JSON.parse(fs.readFileSync('content/zh/curriculum.json', 'utf8')), hsk = loadHsk();
export const HERO = { name: '艾明', py: 'Ài Míng', ru: 'Эмин', who: 'разработчик из Баку, живёт в Ташкенте: сайты, мобильные приложения, интеграции, ИИ-агенты; приезжает в Китай путешествовать' };
const CAST = [HERO,
  { name: '王雷', py: 'Wáng Léi', ru: 'Ван Лэй', who: 'независимый разработчик из Ханчжоу, познакомился с Эмином в интернете, потом друг и возможный партнёр' },
  { name: '刘芳', py: 'Liú Fāng', ru: 'Лю Фан', who: 'жена Ван Лэя, учительница начальной школы' },
  { name: '李阿姨', py: 'Lǐ āyí', ru: 'тётя Ли', who: 'хозяйка гостевой квартиры в Ханчжоу, где Эмин останавливается' },
  { name: '陈小明', py: 'Chén Xiǎomíng', ru: 'Чэнь Сяомин', who: 'студент-магистрант, снимает соседнюю комнату, языковой партнёр Эмина' },
  { name: '赵师傅', py: 'Zhào shīfu', ru: 'мастер Чжао', who: 'водитель и мастер на все руки, старый друг тёти Ли' }];
const WHO = `Герой курса: ${HERO.ru} (${HERO.name}), мужчина, 28 лет, ${HERO.who}. Китайского сначала не знает. Говорит с людьми на улице, решает бытовые вопросы, договаривается, знакомится с местными разработчиками. Другие герои: ${CAST.slice(1).map((c) => `${c.ru} (${c.name}), ${c.who}`).join('; ')}.
Рамки жизни героя: въезжает без визы, до 30 дней за поездку. Он НЕ работает в Китае: нет начальника, зарплаты, больничного, отпуска, вида на жительство, счёта в китайском банке, годового договора аренды. Деловые встречи, знакомства, хакатон, обсуждение совместного проекта можно. Платит иностранными Visa и Mastercard через Alipay и WeChat. Дорогу ищет в телефоне, прохожих о ней не спрашивает. К молодому мужчине обращаются 帅哥, 小伙子, 兄弟.`;

async function step(name, system, user, check, tries = 3) {
  const file = path.join(CACHE, name + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  let note = '', best;
  for (let k = 1; k <= tries; k++) {
    const r = await askClaude({ system: system + '\n' + JSON_ONLY, user: user + note, model: 'opus' }), j = parseJson(r.text).json, bad = check(j);
    console.log(`${name}: ${Math.round(r.ms / 1000)} с, замечаний ${bad.length}`, bad.slice(0, 5).join(' | '));
    if (!best || bad.length < best._issues.length) best = { ...j, _issues: bad };
    if (!bad.length) break;
    note = `\n\nПрошлый ответ:\n${JSON.stringify(j)}\n\nПроверка нашла ошибки, исправь их и пришли весь ответ:\n${bad.slice(0, 40).join('\n')}`;
  }
  fs.writeFileSync(file, JSON.stringify(best)); return best;
}
/** То, чего в жизни этого героя нет. Ловит и старую героиню, и работу по найму. */
export const FOREIGN_TO_HERO = /(?<![а-яё])Анн[аеуыо](?![а-яё])|安娜|Росси|俄罗斯|вид на жительство|居留|зарплат|больничн|отпрос|испытательн|увольн|трудовой договор|открыва\S* счёт|годовой договор|его начальник/i;
const gid = new Map(plan.grammar.map((g) => [g.id, g]));
const facts = fs.readFileSync(NOTES + 'puteshestvennik.md', 'utf8');

// ---- 1. Новая история целиком, одним запросом: так она остаётся связной ----
const story = await step('h1-story', `Ты методист и сценарист курса разговорного китайского. ${WHO}
Перепиши историю курса под этого героя: названия уроков и сцены всех 140 дней. Слова и грамматика дней уже назначены и не меняются: новая сцена должна естественно их использовать. Темы (topic) выбирай из тех же, что есть, все должны остаться в курсе.
Линия: уроки 1–22 первая поездка (Ханчжоу, немного Шанхай); 23–40 вторая, длиннее по стране (Сиань, Чэнду, Шанхай, Харбин и другое) и переписка с друзьями из Ташкента между поездками; 41–70 третья и следующие: свой круг друзей, месяц в гостевой квартире, встречи разработчиков, хакатон, разговор с возможным партнёром или заказчиком о проекте, сроках и цене, свадьба, родители в гостях. Рабочие слова HSK (собеседование, договор, зарплата, отпуск) живут в рассказах и делах китайских друзей или в переговорах о проекте, а не в найме героя.
Сохрани проверенные жизненные находки старых сцен, если герой может в них попасть: временная SIM в аэропорту, личный код продавца, курьер у ворот, Didi и вход, закрытый выход метро, бронь в Линъинь, ручной проход на вокзале, примерка на Сыцзицине, регистрация проживания за 24 часа, откат релиза (у друга или в общем проекте), забытый в такси телефон.
У каждой сцены есть цель и живая заминка или договорённость. Одно предложение на сцену, до 40 слов.
everyday: 60–80 бытовых слов сверх HSK для такого путешественника, среди них 阿塞拜疆, 塔什干, 免签, 民宿, 微信, 支付宝, 二维码, с номером урока.`,
  plan.lessons.map((l) => `${l.n}. ${l.title} [${l.topic}] HSK ${l.hsk}\n` + l.days.map((d) => `  ${d.id} было: ${d.title}. ${d.scene} | слова: ${d.words.map((w) => w.w).join(' ')} | грамматика: ${d.grammar.map((g) => gid.get(g).pattern).join('; ')}`).join('\n')).join('\n') + `\n\nФАКТЫ:\n${facts}\n\nСхема: {"lessons":[{"n":1,"title":"","topic":"","days":[{"title":"","scene":""},{"title":"","scene":""}]}],"everyday":[{"w":"","py":"","ru":"","lesson":1}]}`,
  (j) => {
    const bad = [], topics = new Set(plan.lessons.map((l) => l.topic)), got = new Set((j.lessons || []).map((l) => l.topic));
    if (j.lessons?.length !== 70) bad.push(`уроков ${j.lessons?.length}, нужно 70`);
    (j.lessons || []).forEach((l, i) => { if (l.n !== i + 1 || l.days?.length !== 2 || l.days.some((d) => !d.scene || !d.title)) bad.push(`урок ${i + 1}: неполный`); if (!topics.has(l.topic)) bad.push(`урок ${l.n}: новая тема «${l.topic}»`); const t = [l.title, ...(l.days || []).flatMap((d) => [d.title, d.scene])].join(' '), m = t.match(FOREIGN_TO_HERO); if (m) bad.push(`урок ${l.n}: у героя этого нет: «${m[0]}»`); });
    for (const t of topics) if (!got.has(t)) bad.push(`пропала тема «${t}»`);
    const ev = (j.everyday || []).filter((e) => (hsk.exam.get(e.w) ?? 9) > 4); if (ev.length < 50) bad.push(`everyday вне HSK 1–4: ${ev.length}, нужно 60–80`);
    for (const w of ['阿塞拜疆', '塔什干', '免签', '民宿', '微信', '支付宝', '二维码']) if (!(j.everyday || []).some((e) => e.w === w)) bad.push(`everyday: нет ${w}`);
    return bad.concat(pinyinIssues((j.everyday || []).map((e) => ({ where: 'everyday', text: e.w, py: e.py }))).filter((i) => i.level === 'error').map((i) => i.what));
  });

// ---- 2. Свежий редактор сверяет сцены с заметками исследования и со словами дня ----
const ids = new Set(plan.lessons.flatMap((l) => l.days.map((d) => d.id))), S = new Map(story.lessons.flatMap((l) => l.days.map((d, i) => [`${l.n}.${i + 1}`, d])));
const allNotes = fs.readdirSync(NOTES).map((f) => fs.readFileSync(NOTES + f, 'utf8')).join('\n');
const audit = await step('h2-audit', `Ты носитель из Ханчжоу и строгий редактор. ${WHO}
Проверь все сцены. Исправь те, где: этого не бывает в Китае 2026 года по заметкам; герой делает то, чего не может по своим рамкам; слова дня не подходят сцене; нет цели; сцена повторяет другую. Хорошие не трогай. Не больше 30 правок.`,
  `СЦЕНЫ:\n${story.lessons.map((l) => `${l.n}. ${l.title} [${l.topic}]\n` + l.days.map((d, i) => `  ${l.n}.${i + 1} ${d.title}. ${d.scene} | слова: ${plan.lessons[l.n - 1].days[i].words.map((w) => w.w).join(' ')}`).join('\n')).join('\n')}\n\nЗАМЕТКИ ИССЛЕДОВАНИЯ:\n${allNotes}\n\nСхема: {"changes":[{"day":"1.1","title":"","scene":"","why":""}]}`,
  (j) => (j.changes || []).flatMap((c) => [!ids.has(c.day) && `нет дня ${c.day}`, (!c.scene || !c.title) && `${c.day}: нет сцены`, FOREIGN_TO_HERO.test(c.title + c.scene) && `${c.day}: у героя этого нет: «${(c.title + ' ' + c.scene).match(FOREIGN_TO_HERO)[0]}»`].filter(Boolean)));
for (const c of audit.changes) S.set(c.day, { title: c.title, scene: c.scene });
const brief = (a, b) => story.lessons.filter((l) => l.n >= a && l.n <= b).map((l) => `${l.n}. ${l.title} [${l.topic}] HSK ${plan.lessons[l.n - 1].hsk}\n` + [1, 2].map((i) => { const d = S.get(`${l.n}.${i}`); return `  ${d.title}. ${d.scene}`; }).join('\n')).join('\n');
const inBlock = (j, a, b) => { const g = new Set((j.lessons || []).map((l) => l.n)); return Array.from({ length: b - a + 1 }, (_, i) => a + i).filter((n) => !g.has(n)).map((n) => `нет урока ${n}`); };
const pyBad = (list) => pinyinIssues(list).filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.what}`);

// ---- 3–5. Живые ответы, надписи и тонкости: независимы друг от друга ----
const rules = plan.speech.map((r) => `${r.book} → ${r.say}`).join('; ');
const blocks = [[1, 14], [15, 28], [29, 42], [43, 56], [57, 70]];
const [real, screens, know] = await Promise.all([
  Promise.all(blocks.map(([a, b]) => step(`h3-real-${a}`, `Ты носитель путунхуа из Ханчжоу. ${WHO}
Для каждого урока: can: что герой сможет сделать, одно действие с результатом; hear: 3 реплики, которые ему действительно скажут, коротко, с частицами, без подлежащего, бытовыми словами, слова могут быть выше уровня; twist: что пойдёт не по плану; save: одна простая фраза, которой он выкрутится (в уроках 1–6 набор выживания: не понял, повторите, медленнее, напишите, как это сказать, я учу китайский).
Речь юга: 哪里, 这里, 一点. Правила: ${rules}
Пиньинь: словарные тоны, 一 всегда yī, 不 всегда bù, нейтральный тон без знака. Числа иероглифами. Латинские слова в пиньине повторяй как есть.`,
  `УРОКИ:\n${brief(a, b)}\n\nСхема: {"lessons":[{"n":${a},"can":"","hear":[{"text":"","py":"","ru":"","who":""}],"twist":"","save":{"text":"","py":"","ru":""}}]}`,
  (j) => inBlock(j, a, b).concat((j.lessons || []).flatMap((l) => [(!l.can || !l.twist || !l.save?.text || l.hear?.length !== 3 || l.hear.some((h) => !han(h.text))) && `урок ${l.n}: заполнено не всё`, FOREIGN_TO_HERO.test([l.can, l.twist].join(' ')) && `урок ${l.n}: у героя этого нет`].filter(Boolean)),
    pyBad((j.lessons || []).flatMap((l) => [...(l.hear || []), l.save].filter(Boolean).map((h) => ({ where: `урок ${l.n}`, text: h.text, py: h.py })))))))),
  Promise.all([[1, 24], [25, 48], [49, 70]].map(([a, b]) => step(`h4-screen-${a}`, `Ты носитель, хорошо знаешь китайские приложения. ${WHO}
Для каждого урока 3–5 коротких надписей, которые герой увидит в этой ситуации: кнопки и статусы 高德地图, 滴滴, 微信, 支付宝, 美团, 淘宝, 12306, 携程, таблички в метро, на вокзале, в больнице, магазине, отеле. Только настоящие формулировки, которые ты уверенно помнишь. where: где видно, по-русски. Не повторяй надписи между уроками. Без цифр. Пиньинь: словарные тоны, 一 yī, 不 bù.`,
  `${brief(a, b)}\n\nСхема: {"lessons":[{"n":${a},"screen":[{"text":"","py":"","ru":"","where":""}]}]}`,
  (j) => inBlock(j, a, b).concat((j.lessons || []).filter((l) => (l.screen?.length || 0) < 3).map((l) => `урок ${l.n}: меньше 3 надписей`), pyBad((j.lessons || []).flatMap((l) => l.screen.map((s) => ({ where: `урок ${l.n}`, text: s.text, py: s.py }))))))) ),
  step('h5-know', `Ты редактор курса. ${WHO}
Собери тонкости жизни в Китае для этого героя: 1–3 на урок там, где есть что сказать, всего 80–110. Каждая: одна фраза по-русски, полезная путешественнику. Только то, что прямо сказано в заметках; не обобщай правило одной фирмы или одного города на всех, называй город, если факт про него. Не бери то, что нужно только работающим по найму в Китае. Без повторов. url копируй из заметок точно. basis: official, press, guide, people. Строки с [composed], [R], [MK], UNSOURCED фактом не считаются.`,
  `УРОКИ:\n${brief(1, 70)}\n\nЗАМЕТКИ:\n${allNotes}\n\nСхема: {"know":[{"n":1,"fact":"","url":"","basis":"official"}]}`,
  (j) => { const k = j.know || [], seen = new Set(); return (k.length < 75 ? [`тонкостей ${k.length}, нужно 80–110`] : []).concat(k.flatMap((x) => { const dup = seen.has(x.fact); seen.add(x.fact); return [!(x.n >= 1 && x.n <= 70) && `нет урока ${x.n}`, !allNotes.includes(x.url) && `ссылки нет в заметках: ${x.url}`, !['official', 'press', 'guide', 'people'].includes(x.basis) && `урок ${x.n}: basis ${x.basis}`, dup && `повтор: ${x.fact}`, /российск/i.test(x.fact) && `урок ${x.n}: про Россию не нужно`].filter(Boolean); })); }),
]);

// ---- Сборка ----
const R = new Map(real.flatMap((x) => x.lessons).map((l) => [l.n, l])), SC = new Map(screens.flatMap((x) => x.lessons).map((l) => [l.n, l.screen]));
plan.cast = CAST;
for (const g of plan.grammar) g.example = g.example.replaceAll('安娜', HERO.name).replaceAll('俄罗斯', '阿塞拜疆');
for (const l of plan.lessons) {
  const s = story.lessons[l.n - 1], { can, hear, twist, save } = R.get(l.n);
  l.title = s.title; l.topic = s.topic;
  l.days.forEach((d) => Object.assign(d, { title: S.get(d.id).title, scene: S.get(d.id).scene }));
  l.real = { can, hear, twist, save, screen: SC.get(l.n) };
  l.know = know.know.filter((k) => k.n === l.n).map(({ fact, url, basis }) => ({ fact, url, basis }));
  l.everyday = story.everyday.filter((e) => e.lesson === l.n && (hsk.exam.get(e.w) ?? 9) > 4).map(({ w, py, ru }) => ({ w, py, ru, hsk: hsk.exam.get(w) ?? null }));
}
const fix = JSON.parse(fs.readFileSync('content/zh/corrections.json', 'utf8'));
for (const c of fix.hero?.scenes || []) Object.assign(plan.lessons.flatMap((l) => l.days).find((d) => d.id === c.day), { scene: c.scene, ...(c.title ? { title: c.title } : {}) });
for (const c of fix.hero?.know_drop || []) { const k = plan.lessons[c.n - 1].know, i = k.findIndex((x) => x.fact.startsWith(c.starts)); if (i >= 0) k.splice(i, 1); else console.log('ручная правка не нашла место:', c.starts); }
for (const c of fix.hero?.know_edit || []) { const k = plan.lessons[c.n - 1].know.find((x) => x.fact.startsWith(c.starts)); if (k) k.fact = c.fact; else console.log('ручная правка не нашла место:', c.starts); }
fs.writeFileSync('content/zh/curriculum.json', JSON.stringify(plan, null, 1) + '\n');
console.log('правок редактора', audit.changes.length, '| тонкостей', know.know.length, '| бытовых слов', plan.lessons.reduce((a, l) => a + l.everyday.length, 0), '| осталось замечаний', [story, audit, know, ...real, ...screens].reduce((a, x) => a + x._issues.length, 0));
audit.changes.forEach((c) => console.log(`  ${c.day} ${c.title}: ${c.why}`));
