// content/zh/review.md: всё, в чём проверки не уверены. Собирается из итогов lessons.mjs и voice.mjs.   node packs/zh/build/review.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../../../engine/claude.mjs';

const W = path.join(DATA_DIR, 'lessons'), text = fs.readFileSync(path.join(W, 'review-text.md'), 'utf8').split('\n').slice(4).join('\n').trim();
const audio = JSON.parse(fs.readFileSync(path.join(W, 'review-audio.json'), 'utf8')), phrases = audio.filter((a) => a.syl.length > 2), short = audio.filter((a) => a.syl.length <= 2);
const total = Object.keys(JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'audio', 'zh', 'index.json'), 'utf8')).clips).length;
const row = (a) => `- [ ] ${a.where}: ${a.text}. Слог ${a.miss.join(', ')}. Услышано «${a.heard}». Голос ${a.human ? 'живой' : a.voice}, файл \`${a.file}\``;
fs.writeFileSync('content/zh/review.md', `# На проверку носителю

Собирается сам: \`node packs/zh/build/review.mjs\`. Уроки проверены программой и моделью-рецензентом, но живой носитель их ещё не читал.
Если найдёте неточность, поправьте её в \`content/zh/lessons-fixes.json\`: так правка переживёт пересборку.

## Текст

${text || 'Открытых вопросов нет.'}

## Звук

Каждый файл слушали две модели распознавания. Здесь то, где хотя бы один слог не услышала ни одна из них: ${audio.length} из ${total} файлов.

### Фразы

${phrases.map(row).join('\n') || 'Нет.'}

### Отдельные слова и слоги

Короткие звуки без соседей модели узнают плохо, поэтому большая часть этого списка, скорее всего, звучит верно.

${short.map(row).join('\n') || 'Нет.'}
`);
console.log('фраз', phrases.length, 'коротких', short.length);
