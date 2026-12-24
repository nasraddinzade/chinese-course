// Разборы фраз: почему по-китайски сказано так, а в переводе другие слова.   node packs/zh/build/notes.mjs 1-10
// Пишутся сразу на трёх языках: разница с русским, азербайджанским и английским разная, дословный перевод разбора её бы исказил.
// Итог: content/zh/line-notes.json (русский) и content/zh/i18n/<язык>/notes.json. Готовые дни берутся из кэша.
import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, ClaudeError } from '../../../engine/claude.mjs';
import { DATA_DIR } from '../../../engine/paths.mjs';
import { runJobs } from '../../../engine/jobs.mjs';
import { pinyinIssues } from '../pinyin.mjs';
import { checkTranslation, CYR } from '../localize.mjs';
import { unknownParts, unseenInTasks } from './seen.mjs';
import { prepareCourse } from '../content.mjs';

const DIR = 'content/zh', OUT = `${DIR}/line-notes.json`, WORK = path.join(DATA_DIR, 'lessons'), read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT' && d !== undefined) return d; throw e; } };
const LANGS = ['ru', 'az', 'en'], plan = read(`${DIR}/curriculum.json`), words = plan.lessons.flatMap((l) => l.days.flatMap((d) => d.words.map((w) => w.w)));
const lessons = fs.readdirSync(`${DIR}/lessons`).sort().map((f) => read(`${DIR}/lessons/${f}`)), dict = (lang, n) => ({ ...read(`${DIR}/i18n/${lang}/${String(n).padStart(2, '0')}.json`, {}), ...read(`${DIR}/i18n/${lang}/plan.json`, {}) });

const lifeWords = read(`${DIR}/life-words.json`); prepareCourse(lessons, plan, { life: lifeWords });
/** Фразы раздела «В жизни» — как ещё один маленький диалог урока: id «1.life». */
const lifeDay = (l) => ({ id: `${l.n}.life`, life: true, scene: l.real.can, grammar: [], dialogue: [...l.real.hear.map((h) => ({ ...h, who: h.who || 'собеседник' })), { ...l.real.save, who: 'Эмин' }] });

const RULES = `Ты преподаватель китайского, носитель путунхуа, свободно говоришь по-русски, по-азербайджански и по-английски. Ученик взрослый, начинает с нуля.
Он читает реплику и перевод и спрашивает: «почему в переводе одни слова, а в китайском другие, если смысл один?» Ответь на это для реплик, где китайская фраза и перевод устроены по-разному.
ЧТО РАЗБИРАТЬ: выпавшее подлежащее или глагол; частицы, которых нет в переводе (吧, 啊, 呢, 了, 哦, 哈, 嘛, 呀); устойчивые обороты (…就好, …来着, 慢走, 不客气, 怎么说); другой порядок слов; слово, у которого здесь не словарное значение; вежливость и обращения (帅哥, 师傅, 阿姨); то, что по-китайски короче или длиннее. Реплики, где всё совпадает слово в слово, пропускай. Обычно выходит 5–9 разборов на диалог.
КАК ПИСАТЬ note: 2–4 коротких предложения простыми словами. Назови китайское слово или оборот, скажи, какой смысл даёт именно оно, и почему в языке ученика это выражается иначе. Закончи правилом, которое можно применить самому. Без терминов, которые новичок не знает; если термин нужен, сразу поясни. Обращение на «вы» (по-азербайджански «siz»).
literal: дословно, слово за словом в китайском порядке, пусть коряво, на языке ученика. Каждое китайское слово должно быть узнаваемо; у частиц без перевода в скобках скажи, что они дают.
ВАЖНО: note на трёх языках это не перевод друг друга. В русском сравнивай с русским переводом, в азербайджанском с азербайджанским переводом, в английском с английским. Утверждения о языке ученика должны быть верны. Китайские иероглифы внутри note во всех трёх языках одни и те же и в том же количестве. Пиньинь в note не пиши.
Азербайджанский: живая литературная норма Баку, латиница с ə ğ ı ö ü ç ş, без калек и турецких слов; кавычки «». Английский: простой, живой; кавычки “ ”. Имена: Emin, Wang Lei и так далее, пиньинем без тонов.
example (желательно): ещё одна короткая фраза с тем же оборотом, ТОЛЬКО из слов, которые ученик уже видел (список дан). Если из них естественной фразы не выходит, example: null.
Ответ только JSON: {"notes":[{"n":<номер реплики>,"ru":{"literal":"","note":""},"az":{"literal":"","note":""},"en":{"literal":"","note":""},"example":{"text":"китайская пунктуация","py":"словарные тоны, 一 yī, 不 bù","ru":"","az":"","en":""}|null}]}`;

/** Замечания к разборам одного дня. */
export function checkNotes(day, notes, seen) {
  const bad = []; const min = day.life ? 2 : 3; if (!Array.isArray(notes) || notes.length < min) return [`разборов ${notes?.length ?? 0}, нужно хотя бы ${min}`]; const used = new Set();
  notes.forEach((x, i) => {
    const l = day.dialogue[x.n], add = (s) => bad.push(`разбор ${i} (реплика ${x.n}): ${s}`); if (!l) return add('нет такой реплики'); if (used.has(x.n)) add('вторая запись к той же реплике'); used.add(x.n);
    for (const g of LANGS) for (const f of ['literal', 'note']) { const s = x[g]?.[f]; if (!s?.trim()) add(`${g}.${f} пусто`); else { if (g !== 'ru') checkTranslation(x.ru?.[f] || '', s, g, f).filter((b) => !(f === 'literal' && /длинно/.test(b))).forEach((b) => add(`${g}.${f}: ${b}`)); if (g === 'ru' && !CYR.test(s)) add(`ru.${f} не по-русски`); if (f === 'note' && (s.length < 60 || s.length > 520)) add(`${g}.note: длина ${s.length}, нужно 60–520`); } }
    const frag = [...String(x.ru?.note).matchAll(/\p{Script=Han}+/gu)].map((m) => m[0]); if (!frag.some((f) => [...f].some((c) => l.text.includes(c)))) add('в note нет слова из реплики');
    if (x.example) { const e = x.example, u = unknownParts(e.text, seen); if (u.length) add(`пример: ученик ещё не видел ${u.join(' ')} в «${e.text}»`); if (/[,.!?]/.test(e.text) || /\d/.test(e.text)) add('пример: китайская пунктуация и иероглифы вместо цифр'); if (e.text === l.text) add('пример повторяет реплику'); for (const g of LANGS) if (!e[g]?.trim() || (g !== 'ru' && CYR.test(e[g]))) add(`пример: нет перевода ${g}`); }
  });
  pinyinIssues(notes.filter((x) => x.example).map((x) => ({ where: `пример к реплике ${x.n}`, text: x.example.text, py: x.example.py }))).filter((i) => i.level === 'error').forEach((i) => bad.push(`${i.where}: ${i.what}`));
  return bad;
}
const ask = async (system, user) => { const r = await askClaude({ system, user, model: 'opus' }); try { return parseJson(r.text).json; } catch (e) { throw new ClaudeError('json', e.message); } };

async function build(l, d) {
  const file = path.join(WORK, `notes-${d.id}.json`); if (fs.existsSync(file)) { const c = read(file); if (JSON.stringify(c.lines) === JSON.stringify(d.dialogue.map((x) => x.text))) return c.notes; }
  const az = dict('az', l.n), en = dict('en', l.n), seen = d.life ? new Set([...unseenInTasks(lessons, words, { until: `${l.n}.1` }), ...l.real.words.map((w) => w.w)]) : unseenInTasks(lessons, words, { until: d.id }), key = (x) => `${x.text}|${x.ru}`;
  const brief = `УРОК ${l.n}, день ${d.id}. ${d.scene}\nКОНСТРУКЦИИ, КОТОРЫЕ ЭТОТ ДЕНЬ УЖЕ ОБЪЯСНЯЕТ ОТДЕЛЬНО (их не повторяй): ${d.grammar.map((g) => g.title).join('; ') || 'нет'}\nУЧЕНИК ВИДЕЛ СЛОВА: ${[...seen].join(' ')}\nРЕПЛИКИ:\n${d.dialogue.map((x, n) => JSON.stringify({ n, who: x.who, zh: x.text, words: x.tokens.map((t) => `${t.w}=${t.ru}`).join(' '), ru: x.ru, az: az[key(x)], en: en[key(x)] })).join('\n')}`;
  let notes = (await ask(RULES, brief)).notes, bad = checkNotes(d, notes, seen);
  for (let k = 0; bad.length && k < 3; k++) { const r = await ask(`${RULES}\nТеперь исправь готовые разборы по замечаниям проверки. Верни весь список целиком в том же виде.`, `${brief}\n\nРАЗБОРЫ:\n${JSON.stringify(notes)}\n\nЗАМЕЧАНИЯ:\n${bad.join('\n')}`), b = checkNotes(d, r.notes, seen); if (b.length <= bad.length) { notes = r.notes; bad = b; } }
  // Второй читатель проверяет факты: неверное объяснение хуже, чем никакого
  const rev = await ask(`Ты строгий редактор: китаист-носитель, знаешь русский, азербайджанский и английский как родные. Проверь разборы фраз для новичка. Ищи только настоящие ошибки: неверное значение слова или оборота; приписанный частице смысл, которого у неё нет; неправда о языке ученика; literal пропускает или путает слова; калька, неестественная фраза, опечатка; пример, которого носитель так не скажет. Для каждой ошибки дай исправленный разбор целиком. Хорошее не трогай.\n${RULES}\nОтвет только JSON: {"fixes":[{"n":<номер реплики>,"why":"что было не так","note":<весь исправленный объект разбора или null, чтобы убрать>}]}`, `${brief}\n\nРАЗБОРЫ:\n${JSON.stringify(notes)}`);
  let fixed = 0; for (const f of rev.fixes || []) { const i = notes.findIndex((x) => x.n === f.n); if (i < 0) continue; const next = f.note ? notes.with(i, { ...f.note, n: f.n }) : notes.toSpliced(i, 1); const b = checkNotes(d, next, seen); if (b.length <= bad.length) { notes = next; bad = b; fixed++; } }
  notes = notes.map((x) => (x.example && bad.some((b) => b.includes(`реплика ${x.n})`) && b.includes('пример')) ? { ...x, example: null } : x)); bad = checkNotes(d, notes, seen); // неудачный пример просто убираем
  if (bad.length) throw new Error(bad.slice(0, 4).join('; '));
  fs.writeFileSync(file, JSON.stringify({ lines: d.dialogue.map((x) => x.text), notes }, null, 1)); console.log(`${d.id}: разборов ${notes.length}, с примером ${notes.filter((x) => x.example).length}, редактор поправил ${fixed}`); return notes;
}

if (process.argv[1]?.endsWith('notes.mjs')) {
  const [a, b] = (process.argv[2] || '1-10').split('-').map(Number), jobs = lessons.filter((l) => l.n >= a && l.n <= (b || a)).flatMap((l) => [...l.days, lifeDay(l)].filter((d) => !process.argv.includes('--only') || process.argv.includes(d.id)).map((d) => ({ id: d.id, run: () => build(l, d) })));
  const { done, failed } = await runJobs(jobs, { parallel: Number(process.env.PARALLEL) || 8 }), all = read(OUT, {}), tr = { az: read(`${DIR}/i18n/az/notes.json`, {}), en: read(`${DIR}/i18n/en/notes.json`, {}) };
  for (const [id, notes] of done) { const d = lessons.flatMap((l) => [...l.days, lifeDay(l)]).find((x) => x.id === id); all[id] = notes.sort((x, y) => x.n - y.n).map((x) => { const text = d.dialogue[x.n].text; for (const g of ['az', 'en']) { for (const f of ['literal', 'note']) tr[g][x.ru[f]] = x[g][f]; if (x.example) tr[g][`${x.example.text}|${x.example.ru}`] = x.example[g]; } return { text, literal: x.ru.literal, note: x.ru.note, ...(x.example ? { example: { text: x.example.text, py: x.example.py, ru: x.example.ru } } : {}) }; }); }
  fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(all).sort(([x], [y]) => x.localeCompare(y, 'en', { numeric: true }))), null, 1) + '\n'); for (const g of ['az', 'en']) fs.writeFileSync(`${DIR}/i18n/${g}/notes.json`, JSON.stringify(tr[g], null, 1) + '\n');
  for (const [id, e] of failed) console.log('НЕ ГОТОВ', id, e.message); console.log(`готово дней ${done.size} из ${jobs.length}, разборов ${[...done.values()].flat().length}`);
}
