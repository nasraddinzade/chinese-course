// Уроки через claude -p.   node packs/zh/build/lessons.mjs 1-10 [--only 3.1]
// День: написать → автопроверки → точечные правки → смысловая рецензия → снова автопроверки. Сомнительное уходит в review.md.
// Каждый день сохраняется сразу, поэтому обрыв или лимит подписки не теряет готовое.

import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, DATA_DIR, ClaudeError } from '../../../engine/claude.mjs';
import { runJobs } from '../../../engine/jobs.mjs';
import { checkDay, applyFix, phrases, LATIN_OK } from './check.mjs';
import { pinyinIssues } from '../pinyin.mjs';
import { loadHsk } from './hsk.mjs';
import { unseenInTasks } from './seen.mjs';
import { HERO, CAST, WHO } from './story.mjs';

const plan = JSON.parse(fs.readFileSync('content/zh/curriculum.json', 'utf8')), hsk = loadHsk();
const DAYS = plan.lessons.flatMap((l) => l.days.map((d, i) => ({ ...d, l, i }))), gram = new Map(plan.grammar.map((g) => [g.id, g]));
const WORK = path.join(DATA_DIR, 'lessons'), OUT = 'content/zh/lessons'; fs.mkdirSync(WORK, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const cast = Object.fromEntries(CAST.map((c) => [c.ru, c])), names = CAST.flatMap((c) => [c.name, c.name.slice(-2)]).concat('小明', '艾', '王', '李', '赵', '陈', '刘');
const official = new Map(hsk.py); for (const l of plan.lessons) for (const e of l.everyday) official.set(e.w, [e.py]); for (const c of CAST) official.set(c.name, [c.py]);

/** Что ученик знает к этому дню и что в нём нового. */
export function daySpec(id) {
  const at = DAYS.findIndex((d) => d.id === id), d = DAYS[at], before = DAYS.slice(0, at);
  const everyday = d.i === 0 ? d.l.everyday : []; // бытовые слова урока приходят в первый день
  const known = new Set(before.flatMap((x) => x.words.map((w) => w.w)).concat(plan.lessons.filter((l) => l.n < d.l.n || (l.n === d.l.n && d.i > 0)).flatMap((l) => l.everyday.map((e) => e.w))));
  return { d, words: d.words, everyday, points: d.grammar.map((g) => gram.get(g)), known, names, cast, hero: HERO.ru, kit: plan.lessons.filter((l) => l.n <= d.l.n).map((l) => l.real.save.text), prev: before.at(-1), next: DAYS[at + 1] };
}

const RULES = `Ты носитель путунхуа из Ханчжоу, сценарист и методист для русскоязычных взрослых. Пишешь один учебный день курса разговорного китайского. Отвечаешь только валидным JSON, без markdown. Внутри строк кавычки «».
${WHO}

ГЛАВНОЕ. ${HERO.ru} говорит ТОЛЬКО пройденными и новыми словами дня и заученными фразами, просто, но так, как сказал бы живой человек. Собеседники отвечают по-настоящему: коротко, без подлежащего, с частицами, у них до 3 незнакомых слов на реплику, и каждое такое слово есть в listen. В сцене есть цель, заминка и чем кончилось. Никаких учебниковых фраз («你好吗», «我很高兴认识你»). Речь юга: 哪里, 这里, 那里, 一点, а не 哪儿, 这儿, 一点儿 (кроме случаев, когда само слово дня с 儿).

СХЕМА:
{"people":[{"who":"эпизодический герой по-русски","sex":"m|f"}],
"dialogue":[{"who":"имя по-русски","text":"иероглифы с китайской пунктуацией","ru":"живой перевод","tokens":[{"w":"слово","py":"пиньинь","ru":"значение здесь"}]}],
"listen":[{"w":"незнакомое слово собеседника","py":"","ru":""}],
"grammar":[{"id":"g1-01","title":"по-русски","explain":"2–5 предложений простыми словами, на примере реплик диалога","lines":[{"n":0,"part":"точный фрагмент реплики n (счёт с 0)"}],"examples":[{"text":"","py":"","ru":""}],"mistakes":[{"wrong":"","right":"","why":""}],"exercise":{упражнение}}],
"words":[{"w":"","py":"","pos":"сущ.|гл.|прил.|нареч.|мест.|числ.|сч. слово|частица|союз|предлог|выражение","ru":"1–3 значения","example":{"text":"","py":"","ru":""}}],
"exercises":[упражнение]}
УПРАЖНЕНИЯ:
{"type":"choice","prompt":"вопрос по-русски","options":["",""],"answer":"текст варианта","why":"почему"}
{"type":"gap","text":"你___喝茶吗？","ru":"перевод","options":["",""],"answer":"","why":""}
{"type":"order","ru":"фраза по-русски","items":["части в перемешанном порядке"],"answer":"собранная фраза"}
{"type":"match","pairs":[{"zh":"","ru":""}]}
{"type":"listen","say":{"text":"","py":"","ru":""},"prompt":"вопрос по-русски о том, что услышал","options":["по-русски"],"answer":""}
{"type":"react","situation":"где и кто, по-русски","say":{"text":"что вам сказали","py":"","ru":""},"options":[{"text":"","py":"","ru":""}],"answer":"text верного ответа","why":"почему остальные не годятся"}
{"type":"translate","ru":"","answer":"","py":"","accept":["другие верные варианты"]}

ПРАВИЛА:
1. Диалог 9–14 реплик, говорящих 2–3, реплики героя до 14 иероглифов, остальных до 18. Цифры только иероглифами. Латиница только: ${LATIN_OK.join(', ')}. У героя около половины реплик.
2. tokens подряд без пунктуации дают ровно текст реплики. Токен это слово, а не иероглиф; число и счётное слово отдельно. Латиницу тоже отдельным токеном (py повторяет её).
3. Пиньинь: СЛОВАРНЫЕ тоны, 一 всегда yī, 不 всегда bù, третьи тоны не меняются, нейтральный тон без знака. Изменения тонов приложение считает само.
4. Каждое новое слово дня есть в words с примером, и не меньше двух третей звучит в диалоге. Примеры слов и грамматики только из пройденного и новых слов.
5. Каждая конструкция дня звучит в диалоге, лучше дважды. 3–4 примера, 1–3 ошибки именно русскоговорящих. В wrong фраза действительно неверна у носителя, а не просто реже.
6. Упражнений 9–11, все семь типов хотя бы раз, про сегодняшние слова и конструкции. Верный ответ один: неверные варианты однозначно неверны. В listen и react фразы, которые он правда услышит, но ТОЛЬКО из слов, уже прозвучавших в диалоге этого дня или пройденных раньше: упражнение не вводит ничего нового.
7. Русский тёплый и ясный, без канцелярита.`;

const fixSchema = 'Ответ: {"fixes":[{"path":"dialogue.3","value":<новое значение целиком для этого пути>}]}. path как в замечании, счёт с 0; value null удаляет элемент списка. Меняй как можно меньше. Если меняешь реплику, проверь tokens, listen и grammar.lines, которые на неё ссылаются, и пришли правки и для них.';
const apply = (day, fixes) => (fixes || []).reduce((d, f) => applyFix(d, f.path, f.value) || d, day);
const errs = (day, spec) => checkDay(day, spec, { official }).filter((i) => i.level === 'error');
const ask = async (system, user) => { const r = await askClaude({ system, user, model: 'opus' }); try { return parseJson(r.text).json; } catch (e) { throw new ClaudeError('json', `ответ не разобрался: ${e.message}`); } };

export async function buildDay(id, { log = console.log } = {}) {
  const file = path.join(WORK, `${id}.json`); if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const spec = daySpec(id), { d } = spec, t0 = Date.now();
  const brief = `ДЕНЬ ${id}. Урок ${d.l.n} «${d.l.title}», HSK ${d.l.hsk}. ${d.title}\nСЦЕНА: ${d.scene}\nЦЕЛЬ УРОКА: ${d.l.real.can}\nЧТО ПОЙДЁТ НЕ ТАК: ${d.l.real.twist}\nТАК ГОВОРЯТ СОБЕСЕДНИКИ: ${d.l.real.hear.map((h) => h.text).join(' / ')}\n${spec.prev ? `ПЕРЕД ЭТИМ: ${spec.prev.scene}\n` : ''}${spec.next ? `ПОТОМ: ${spec.next.scene}\n` : ''}
НОВЫЕ СЛОВА ДНЯ: ${spec.words.map((w) => `${w.w} (${w.py})`).join(' ')}${spec.everyday.length ? `\nБЫТОВЫЕ СЛОВА (тоже новые, тоже в words): ${spec.everyday.map((w) => `${w.w} (${w.py}, ${w.ru})`).join(' ')}` : ''}
КОНСТРУКЦИИ ДНЯ: ${spec.points.map((p) => `${p.id}: ${p.pattern} (${p.ru}), пример ${p.example}`).join(' | ') || 'новых нет, повторение'}
ЗАУЧЕННЫЕ ФРАЗЫ ЦЕЛИКОМ: ${spec.kit.join(' / ')}
ПРОЙДЕНО РАНЬШЕ: ${[...spec.known].join(' ') || 'ничего, это самый первый день'}`;
  let day = await ask(RULES, brief), bad = errs(day, spec); const first = bad.length;
  for (let k = 0; bad.length && k < 4; k++) {
    const r = await ask(`${RULES}\n\nТеперь ты исправляешь готовый день по замечаниям автоматической проверки.\n${fixSchema}`, `${brief}\n\nДЕНЬ:\n${JSON.stringify(day)}\n\nЗАМЕЧАНИЯ:\n${bad.slice(0, 60).map((b) => `${b.where}: ${b.what}`).join('\n')}`);
    const next = apply(day, r.fixes), left = errs(next, spec); if (left.length <= bad.length) { day = next; bad = left; }
  }
  // Смысл: то, чего словари не видят. Рецензент не знает, что писал Claude.
  const review = await ask(`Ты строгий редактор-носитель из Ханчжоу и методист для русскоязычных новичков. ${WHO}\nПроверь учебный день. Ищи только настоящие проблемы: так не говорят; фраза или слово значат другое; перевод неверен; сцена нелогична или противоречит жизни; объяснение грамматики неверно; «неверная» фраза на самом деле допустима; у упражнения больше одного верного ответа. Простота лексики не проблема: герой знает мало слов (список дан), предлагай замены только из них. Если всё хорошо, верни пустой список.\nКаждая проблема с готовой правкой. Ответ: {"issues":[{"path":"dialogue.3","problem":"по-русски, коротко","severity":"error|minor","fixes":[{"path":"dialogue.3","value":<новое значение целиком>}]}]}. Счёт с 0. Правка реплики требует правок tokens и ссылок grammar.lines на неё.`,
    `${brief}\n\nДЕНЬ:\n${JSON.stringify(day)}`);
  const open = [];
  for (const i of review.issues || []) {
    const next = apply(day, i.fixes), left = errs(next, spec).length;
    if (i.fixes?.length && left <= bad.length && JSON.stringify(next) !== JSON.stringify(day)) { day = next; bad = errs(day, spec); } else open.push({ where: i.path, what: `${i.problem} (${i.severity}, правка рецензента не прошла проверку)`, by: 'рецензент' });
  }
  // Дельные замечания, чья правка не сошлась с проверкой, доводим ещё одним запросом: вместе с тем, что она сломала.
  if (open.length) {
    const r = await ask(`${RULES}\n\nТеперь ты исправляешь готовый день по замечаниям редактора-носителя. Выполни их так, чтобы правила остались соблюдены: новые незнакомые слова собеседников внеси в listen, tokens пересобери.\n${fixSchema}`, `${brief}\n\nДЕНЬ:\n${JSON.stringify(day)}\n\nЗАМЕЧАНИЯ:\n${open.map((o) => `${o.where}: ${o.what}`).join('\n')}`);
    const next = apply(day, r.fixes), left = errs(next, spec); if (r.fixes?.length && left.length <= bad.length) { day = next; bad = left; open.length = 0; }
  }
  const rest = checkDay(day, spec, { official });
  const result = { id, day, open: [...open, ...rest.filter((i) => i.level === 'error').map((i) => ({ ...i, by: 'проверка' }))], disputes: rest.filter((i) => i.level === 'review'), stat: { first, reviewed: review.issues?.length || 0, seconds: Math.round((Date.now() - t0) / 1000) } };
  if (result.open.some((o) => o.by === 'проверка' && /^dialogue$|^grammar$/.test(o.where))) throw new Error(`день ${id} не собрался: ${result.open.map((o) => o.what).join('; ').slice(0, 200)}`);
  fs.writeFileSync(file, JSON.stringify(result, null, 1));
  log(`${id}: ошибок сначала ${first}, замечаний рецензента ${review.issues?.length || 0}, осталось ${result.open.length}, ${result.stat.seconds} с`);
  return result;
}

/** Урок целиком: дни, живая часть плана и id всему, что можно повторять и озвучивать. */
export function assemble(n, results) {
  const l = plan.lessons[n - 1], pos = (w) => hsk.exam.get(w) ?? null;
  return { n, hsk: l.hsk, title: l.title, topic: l.topic, real: l.real, know: l.know, days: l.days.map((d) => {
    const { day } = results.get(d.id), spec = daySpec(d.id), sex = Object.fromEntries((day.people || []).map((p) => [p.who, p.sex]));
    return { id: d.id, title: d.title, scene: d.scene,
      dialogue: day.dialogue.map((x, i) => ({ id: `${d.id}-d${i + 1}`, ...x, hero: x.who === HERO.ru, sex: cast[x.who]?.sex || sex[x.who] || 'm' })),
      listen: day.listen || [],
      grammar: day.grammar.map((g) => ({ ...g, pattern: gram.get(g.id).pattern, hsk: gram.get(g.id).hsk })),
      words: [...spec.words, ...spec.everyday].map((w) => { const x = day.words.find((y) => y.w === w.w); return { id: `w-${w.w}`, ...x, hsk: pos(w.w), everyday: spec.everyday.includes(w) }; }),
      exercises: day.exercises.map((e, i) => ({ id: `${d.id}-e${i + 1}`, ...e })) };
  }) };
}

async function main() {
  const [a, b] = (process.argv[2] || '1-10').split('-').map(Number), only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
  const ids = DAYS.filter((d) => d.l.n >= a && d.l.n <= (b || a) && (!only || d.id === only)).map((d) => d.id);
  const manual = JSON.parse(fs.readFileSync('content/zh/lessons-fixes.json', 'utf8')), fixes = manual.days, settled = Object.keys(manual.readings || {}); // чтения, которые редактор уже решил
  const { done, failed } = await runJobs(ids.map((id) => ({ id, run: () => buildDay(id) })), { parallel: Number(process.env.PARALLEL) || 8 });
  for (const [id, e] of failed) console.log('НЕ ГОТОВ', id, e.message);
  // Правки редактора ложатся поверх, и проверки проходят заново. Замечание рецензента к исправленному месту снято.
  for (const [id, r] of done) {
    const mine = fixes[id] || []; let day = r.day; for (const f of mine) { const next = applyFix(day, f.path, f.value); if (!next) throw new Error(`правка ${id} ${f.path} не легла`); day = next; }
    const heard = new Set([...done].filter(([x]) => DAYS.findIndex((q) => q.id === x) < DAYS.findIndex((q) => q.id === id)).flatMap(([, q]) => q.day.dialogue.flatMap((l) => l.tokens.map((t) => t.w))));
    const all = checkDay(day, { ...daySpec(id), heard }, { official }), fixed = (w) => mine.some((f) => f.path === w || f.path.startsWith(`${w}.`) || w.startsWith(`${f.path}.`));
    done.set(id, { ...r, day, open: [...r.open.filter((o) => o.by === 'рецензент' && !fixed(o.where)), ...all.filter((i) => i.level === 'error').map((i) => ({ ...i, by: 'проверка' }))], disputes: all.filter((i) => i.level === 'review') });
  }
  // Споры о чтении: отдельный запрос, который не знает, что предложил автор
  const disp = [...done.values()].flatMap((r) => r.disputes.filter((x) => x.ch && !settled.some((w) => w.includes(x.ch) && x.text.includes(w))).map((x) => ({ day: r.id, ...x }))), wrong = [], memo = path.join(WORK, 'readings.json'), known = fs.existsSync(memo) ? JSON.parse(fs.readFileSync(memo, 'utf8')) : {}, at = (x) => `${x.text}#${x.k}`, ask1 = disp.filter((x) => !known[at(x)]);
  if (ask1.length) {
    const j = await ask('Ты фонетист, носитель путунхуа. Для каждого пункта выбери чтение указанного иероглифа в этой фразе, словарные тоны, нейтральный 5. Только JSON {"answers":["de5"]}, по одному на пункт, по порядку.', ask1.map((x, i) => `${i}. ${x.text} | «${x.ch}», ${x.k + 1}-й слог | ${[...new Set([x.got, ...x.dict])].sort().join(', ')}`).join('\n'));
    ask1.forEach((x, i) => { if (j.answers?.[i]) known[at(x)] = j.answers[i]; }); fs.writeFileSync(memo, JSON.stringify(known, null, 1));
  }
  for (const x of disp) if (known[at(x)] !== x.got) wrong.push({ ...x, right: known[at(x)] || 'не получено' });
  const lines = ['# На проверку носителю', '', 'Собирается сборкой уроков. Отмеченное здесь прошло автопроверки не полностью или вызвало спор.', ''];
  for (const l of plan.lessons.filter((x) => x.n >= a && x.n <= (b || a))) {
    if (!l.days.every((d) => done.has(d.id))) continue;
    fs.writeFileSync(path.join(OUT, `${String(l.n).padStart(2, '0')}.json`), JSON.stringify(assemble(l.n, done), null, 1) + '\n');
    for (const d of l.days) {
      const r = done.get(d.id), w = wrong.filter((x) => x.day === d.id); if (!r.open.length && !w.length) continue;
      lines.push(`## День ${d.id}. ${d.title}`, '', ...r.open.map((o) => `- [ ] ${o.where}: ${o.what}`), ...w.map((x) => `- [ ] ${x.where}: «${x.text}», ${x.ch}: в уроке ${x.got}, другое мнение ${x.right}`), '');
    }
  }
  // Весь курс подряд, глазами ученика
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')));
  for (const u of unseenInTasks(files, plan.lessons.flatMap((l) => l.days.flatMap((d) => d.words.map((w) => w.w))))) { const s = `РАНО: ${u.where}: «${u.text}», ещё не показывали ${u.unknown.join(' ')}`; console.log(s); lines.push(`- [ ] ${s}`); }
  fs.writeFileSync(path.join(DATA_DIR, 'lessons', 'review-text.md'), lines.join('\n'));
  console.log(`готово дней ${done.size} из ${ids.length}, споров о чтении ${disp.length}, под вопросом ${wrong.length}`);
}
if (process.argv[1]?.endsWith('lessons.mjs')) await main();
