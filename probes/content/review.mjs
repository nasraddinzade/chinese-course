// Смысловая проверка урока отдельным запросом: то, чего не видят словари (естественность, логика сцены, неверное слово).
// node probes/content/review.mjs <урок.json>   — рецензент не знает, какая модель писала урок.
import fs from 'node:fs';
import { askClaude, parseJson } from '../../engine/claude.mjs';

const SYSTEM = `Ты редактор-носитель путунхуа и методист для русскоязычных новичков. Тебе дают урок. Найди только настоящие проблемы: неверное или неестественное слово, нелогичность в сцене, перевод не соответствует фразе, ошибка в объяснении грамматики, у упражнения больше одного верного ответа. Не придирайся к стилю и к простоте лексики: урок для первого уровня. Если проблем нет, верни пустой список.
Ответ: только JSON {"issues":[{"where":"","text":"цитата","problem":"по-русски, коротко","fix":"","severity":"error|minor"}]}. Внутри строк вместо прямых кавычек ставь «».`;
const { lesson } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const r = await askClaude({ system: SYSTEM, user: JSON.stringify(lesson), model: 'opus' });
const { issues } = parseJson(r.text).json;
console.log(`замечаний ${issues.length}, ${Math.round(r.ms / 1000)} с`);
for (const i of issues) console.log(`  [${i.severity}] ${i.where}: ${i.text} — ${i.problem} → ${i.fix}`);
