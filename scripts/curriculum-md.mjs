// Читаемая версия плана: content/zh/CURRICULUM.md. Правится не она, а curriculum.json.
import fs from 'node:fs';
const p = JSON.parse(fs.readFileSync('content/zh/curriculum.json', 'utf8')), g = new Map(p.grammar.map((x) => [x.id, x]));
const total = p.lessons.reduce((a, l) => a + l.days.reduce((b, d) => b + d.words.length, 0), 0);
const out = ['# План курса', '', `70 уроков, по 2 дня на урок. Слов HSK 1–4: ${total}. Грамматических конструкций: ${p.grammar.length}. Бытовых слов сверх HSK: ${p.lessons.reduce((a, l) => a + l.everyday.length, 0)}.`, '', '## Герои', '', ...p.cast.map((c) => `- **${c.ru}** (${c.name}, ${c.py}): ${c.who}`)];
let level = 0;
for (const l of p.lessons) {
  if (l.hsk !== level) { level = l.hsk; out.push('', `## HSK ${level}`); }
  out.push('', `### ${l.n}. ${l.title}`, '', `Тема: ${l.topic}.${l.reliesOn.length ? ` Опирается на уроки: ${l.reliesOn.join(', ')}.` : ''}`);
  for (const d of l.days) {
    out.push('', `**День ${d.id.split('.')[1]}. ${d.title}${/[?!.]$/.test(d.title) ? '' : '.'}** ${d.scene}`, '', `- Слова (${d.words.length}): ${d.words.map((w) => w.w).join(' ')}`);
    if (d.grammar.length) out.push(`- Грамматика: ${d.grammar.map((i) => `${g.get(i).pattern} (${g.get(i).ru})`).join('; ')}`);
  }
  if (l.everyday.length) out.push('', `Бытовое: ${l.everyday.map((e) => `${e.w} ${e.ru}`).join(', ')}`);
}
fs.writeFileSync('content/zh/CURRICULUM.md', out.join('\n') + '\n');
