// Переводы уроков и плана через claude -p.   node packs/zh/build/translate.mjs az en [--check]
// Переводится только недостающее. Порция: перевод → проверки → повтор неудачного → редактор-носитель → снова проверки.
import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, ClaudeError } from '../../../engine/claude.mjs';
import { runJobs } from '../../../engine/jobs.mjs';
import { walk, planView, checkTranslation } from '../localize.mjs';

const DIR = 'content/zh', read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (d !== undefined && e.code === 'ENOENT') return d; throw e; } };
const NAMES = 'Герой Эмин: Emin. Китайские имена пиши пиньинем без тонов: Ван Лэй = Wang Lei, Лю Фан = Liu Fang, Чэнь Сяомин = Chen Xiaoming, Сяо Чжоу = Xiao Zhou и так далее.';
const LANG = {
  az: { name: 'азербайджанский (латиница, литературная норма Баку)', learner: 'азербайджанец', style: `Пиши живым современным азербайджанским, как говорят в Баку, без калек с русского и без турецких слов (не «güzel», а «gözəl»; не «tamam mı», а «yaxşı»). Ə, ğ, ı, ö, ü, ç, ş обязательны. К ученику обращайся на «siz». Друзья в диалогах говорят «sən», продавцам и старшим «siz». ${NAMES} тётя Ли = Li xala, мастер Чжао = usta Zhao. Ханчжоу = Hançjou, Пекин = Pekin, Ташкент = Daşkənd, Баку = Bakı, юань = yuan, баоцзы = baozı, WeChat, Alipay, Диди = DiDi. Термины: подлежащее = mübtəda, сказуемое = xəbər, счётное слово = say sözü, частица = ədat, наречие = zərf, глагол = feil, прилагательное = sifət, существительное = isim, иероглиф = heroqlif, пиньинь = pinyin, тон = ton. Кавычки «».` },
  en: { name: 'английский', learner: 'англоговорящий', style: `Пиши простым живым английским, коротко, с сокращениями (don't, it's). ${NAMES} тётя Ли = Auntie Li, мастер Чжао = Master Zhao. Ханчжоу = Hangzhou, Ташкент = Tashkent, Баку = Baku. Термины: счётное слово = measure word, частица = particle, иероглиф = character, пиньинь = pinyin. Кавычки “ ”.` },
};
const rules = (L) => `Ты переводчик и методист курса разговорного китайского. Переводишь курс с русского на ${L.name}. Ученик: ${L.learner}, начинает с нуля.
${L.style}
ПРАВИЛА:
1. Переводи смысл, а не слова. Если дан китайский текст (zh), сверяйся с ним: перевод должен соответствовать китайскому, русский показывает нужный тон.
2. Короткие значения слов переводи коротко, с тем же числом вариантов. Пояснения в скобках тоже переводи.
3. Поля why, explain, note, literal, item, prompt: объяснение должно быть верным для ученика, чей родной язык ${L.name}. Сравнения с русским («по-русски говорим…») замени на верное сравнение с его языком или просто объясни правило без сравнения. Русский язык в why и explain не упоминай. Не утверждай о языке ученика того, что неверно.
4. Иероглифы, пиньинь, цифры, ___, APP, QR и знаки «→ / +» перенеси без изменений: каждый иероглиф исходника должен быть в переводе столько же раз. Ни одной русской буквы.
5. literal — дословный пересказ китайской фразы словами языка ученика в китайском порядке, пусть и коряво. Одинаковые русские строки переводи одинаково. Разные варианты ответа должны остаться разными.`;
const LESSONS = fs.readdirSync(`${DIR}/lessons`).filter((f) => f.endsWith('.json')).sort();
/** Все строки по файлам словарей. План идёт первым: его названия общие с уроками. */
export function sources() {
  const out = new Map(), seen = new Set(), add = (name, o) => { const m = new Map(); walk(o, (x) => { if (!seen.has(x.key) && !m.has(x.key)) m.set(x.key, { key: x.key, ru: x.ru, zh: x.zh, field: x.field }); }); out.set(name, m); if (name === 'plan') for (const k of m.keys()) seen.add(k); };
  add('plan', planView(read(`${DIR}/curriculum.json`))); add('tones', read(`${DIR}/tones.json`).minimal); add('notes', read(`${DIR}/line-notes.json`, {})); add('signs', read(`${DIR}/signs.json`, { signs: [] }).signs); add('life-words', read(`${DIR}/life-words.json`).words); for (const f of LESSONS) add(f.replace('.json', ''), read(`${DIR}/lessons/${f}`)); return out;
}
const ask = async (system, user) => { const r = await askClaude({ system, user, model: 'opus' }); try { return parseJson(r.text).json; } catch (e) { throw new ClaudeError('json', e.message); } };
const show = (x, i) => JSON.stringify({ i, field: x.field, ...(x.zh ? { zh: x.zh } : {}), ru: x.ru });

async function batch(lang, items) {
  const L = LANG[lang], got = {}, wrong = (x, t) => checkTranslation(x.ru, t, lang, x.field); let todo = items.map((_, i) => i), notes = {};
  for (let k = 0; k < 4 && todo.length; k++) {
    const r = await ask(`${rules(L)}\nОтвет только JSON: {"t":{"<i>":"перевод"}}, по каждому i.`, todo.map((i) => show(items[i], i) + (notes[i] ? `  ← прошлый перевод «${got[i] ?? ''}» не прошёл: ${notes[i]}` : '')).join('\n'));
    notes = {}; for (const i of todo) { const t = r.t?.[i]; const b = wrong(items[i], t); if (typeof t === 'string') got[i] = t.trim(); if (b.length) notes[i] = b.join('; '); } todo = todo.filter((i) => notes[i]);
  }
  const rev = await ask(`Ты строгий редактор, носитель языка: ${L.name}. Знаешь китайский и русский. Проверяешь перевод учебного курса китайского.\n${rules(L)}\nНайди только настоящие ошибки: неверный смысл, неестественная фраза, калька, ложное утверждение о языке ученика, не тот регистр «ты/вы», опечатка, разнобой в терминах. Хорошее не трогай. Ответ только JSON: {"fixes":{"<i>":"исправленный перевод целиком"}}. Если всё хорошо: {"fixes":{}}.`, items.map((x, i) => JSON.stringify({ i, field: x.field, ...(x.zh ? { zh: x.zh } : {}), ru: x.ru, t: got[i] ?? '' })).join('\n'));
  let fixed = 0; for (const [i, t] of Object.entries(rev.fixes || {})) if (items[i] && !wrong(items[i], t).length && t.trim() !== got[i]) { got[i] = t.trim(); fixed++; }
  return { got, fixed, left: items.map((x, i) => [i, wrong(x, got[i])]).filter(([, b]) => b.length) };
}

if (process.argv[1]?.endsWith('translate.mjs')) {
  const langs = process.argv.slice(2).filter((x) => LANG[x]), src = sources(), jobs = [], open = [];
  for (const lang of langs) for (const [name, m] of src) {
    const file = `${DIR}/i18n/${lang}/${name}.json`, dict = read(file, {}), save = () => fs.writeFileSync(file, JSON.stringify(Object.fromEntries([...m.keys()].filter((k) => dict[k]).map((k) => [k, dict[k]])), null, 1) + '\n');
    const need = [...m.values()].filter((x) => !dict[x.key]); if (!need.length) { save(); continue; }
    if (process.argv.includes('--check')) { console.log(lang, name, 'нет перевода:', need.length); continue; }
    const size = Math.ceil(need.length / Math.ceil(need.length / 130));
    for (let i = 0; i < need.length; i += size) { const part = need.slice(i, i + size), id = `${lang} ${name} ${i / size + 1}`; jobs.push({ id, run: async () => { const r = await batch(lang, part); part.forEach((x, k) => { if (r.got[k] && !r.left.some(([j]) => j === k)) dict[x.key] = r.got[k]; }); save(); r.left.forEach(([k, b]) => open.push(`${id}: ${part[k].ru} → ${r.got[k]} (${b.join('; ')})`)); console.log(`${id}: строк ${part.length}, редактор поправил ${r.fixed}, не прошло ${r.left.length}`); } }); }
  }
  if (jobs.length) { const { failed } = await runJobs(jobs, { parallel: Number(process.env.PARALLEL) || 8 }); for (const [id, e] of failed) console.log('НЕ ГОТОВ', id, e.message); open.forEach((o) => console.log('ОСТАЛОСЬ', o)); }
  console.log('готово');
}
