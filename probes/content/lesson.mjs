// Проба 0.4: один пробный урок через claude -p.  node probes/content/lesson.mjs <модель> <файл>
import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, DATA_DIR } from '../../engine/claude.mjs';
import { loadHsk } from '../../packs/zh/build/hsk.mjs';

const [model = 'opus', outName = model] = process.argv.slice(2);

// Вход урока: в этапе 1 придёт из content/zh/curriculum.json.
export const SPEC = {
  id: 'probe-cafe', level: 1, title: 'В кафе', situation: 'Двое знакомых заходят в кафе, заказывают чай и кофе, спрашивают цену и платят.',
  characters: ['Ван Лэй (王雷), мужчина, 28', 'Анна (安娜), женщина, 25, недавно в Китае', 'официантка (服务员), женщина, 22'],
  grammar: ['想 + глагол (хотеть сделать)', 'числительное + счётное слово + существительное (一杯茶)', 'вопрос с 吗'],
  known: '你 我 他 她 们 好 是 不 的 这 那 什么 谁 哪儿 在 有 没有 很 也 都 和 一 二 三 四 五 六 七 八 九 十 个 人 中国 朋友 谢谢 不客气 再见 请 吃 喝 去 来 看 了 呢 吧',
  newWords: '8-12',
};

const SYSTEM = `Ты методист и носитель путунхуа. Пишешь урок китайского для взрослого русскоязычного новичка. Отвечаешь только валидным JSON, без пояснений и без markdown.

СХЕМА:
{"title":"","situation":"","characters":[{"id":"A","name":"王雷","nameRu":"Ван Лэй","gender":"m|f"}],
"dialogue":[{"speaker":"A","text":"иероглифы с пунктуацией","ru":"живой перевод","tokens":[{"w":"слово","py":"пиньинь","ru":"значение здесь"}]}],
"grammar":[{"id":"g1","pattern":"想 + глагол","title":"","lines":[индексы реплик с 0],"anchor":["точный фрагмент из каждой реплики lines"],"explain":"2-4 предложения простыми словами","examples":[{"text":"","py":"","ru":""}],"mistakes":[{"wrong":"","right":"","why":""}],"exercise":{"type":"order|gap|choice","prompt":"","items":["варианты или слова"],"answer":""}}],
"words":[{"w":"","py":"","pos":"сущ.|гл.|прил.|нареч.|мест.|числ.|сч. слово|частица|союз|предлог|выражение","ru":"","hsk":1,"example":{"text":"","py":"","ru":""}}],
"exercises":[{"type":"choice|order|gap|match|listen|translate","prompt":"","items":[],"answer":""}]}

ПРАВИЛА:
1. Диалог 8-16 реплик, 2-3 персонажа, каждая реплика до 14 иероглифов. Так действительно говорят в Китае сегодня, без учебниковой неестественности. Без латиницы и без арабских цифр в тексте.
2. tokens подряд без знаков препинания дают ровно текст реплики без знаков препинания. Токен это слово, не отдельный иероглиф. Числительное и счётное слово — разные токены.
3. Пиньинь с тоновыми знаками, СЛОВАРНЫЕ тоны: 一 всегда yī, 不 всегда bù, два третьих тона не меняются (nǐ hǎo). Изменения тонов приложение считает само. Нейтральный тон без знака. Эризация: 点儿 diǎnr. Слоги слова слитно, слова в примерах через пробел.
4. В диалоге и примерах только слова из списков ИЗВЕСТНО и РАЗРЕШЕНО и имена персонажей. Новых слов (не из ИЗВЕСТНО) столько, сколько задано; каждое есть в words и хотя бы раз в диалоге.
5. Каждая заданная грамматическая конструкция есть минимум в двух репликах. explain привязан к этим репликам. 3-5 примеров, 1-3 ошибки именно русскоговорящих. В mistakes.wrong действительно неверная фраза, в right верная.
6. Упражнений 8, минимум 5 разных типов. answer однозначен и есть среди items там, где это выбор. В order answer собирается ровно из items.
7. Русский: ясно, тепло, без канцелярита. Внутри строк JSON вместо прямых кавычек ставь «».`;

export async function main() {
  const { exam } = loadHsk();
  const allowed = [...exam].filter(([, l]) => l <= SPEC.level).map(([w]) => w);
  const user = `УРОК: ${JSON.stringify({ ...SPEC, known: undefined })}\n\nИЗВЕСТНО: ${SPEC.known}\n\nРАЗРЕШЕНО (HSK ${SPEC.level}): ${allowed.join(' ')}`;
  const r = await askClaude({ system: SYSTEM, user, model });
  const { json, repaired } = parseJson(r.text);
  const out = path.join(DATA_DIR, 'probes', 'content', `${outName}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ meta: { model, models: r.models, ms: r.ms, usage: r.usage, limits: r.limits, repaired, spec: SPEC }, lesson: json }, null, 1));
  console.log(model, r.models.join(), `${(r.ms / 1000).toFixed(0)} с`, 'вых. токенов', r.usage?.output_tokens, 'починка JSON', repaired, 'реплик', json.dialogue?.length, 'слов', json.words?.length, JSON.stringify(r.limits || {}));
}
if (process.argv[1]?.endsWith('lesson.mjs')) await main();
