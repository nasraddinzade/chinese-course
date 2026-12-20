// Пример живого разговора: ученик говорит простыми словами, ему отвечают по-настоящему.  node scripts/sample-talk.mjs 10.1
import fs from 'node:fs';
import { askClaude, parseJson } from '../probes/content/claude.mjs';
import { han, pinyinIssues, segment } from '../probes/content/check.mjs';

const id = process.argv[2] || '10.1', plan = JSON.parse(fs.readFileSync('content/zh/curriculum.json', 'utf8'));
const no = (d) => { const [a, b] = d.split('.').map(Number); return a * 2 + b; }, days = plan.lessons.flatMap((l) => l.days.map((d) => ({ ...d, l })));
const day = days.find((d) => d.id === id), known = new Set(days.filter((d) => no(d.id) <= no(id)).flatMap((d) => d.words.map((w) => w.w)));
for (const l of plan.lessons) if (l.n <= day.l.n) l.everyday.forEach((e) => known.add(e.w));
const names = plan.cast.flatMap((c) => [c.name, c.name.slice(-2)]), kit = plan.lessons.filter((l) => l.n <= day.l.n).map((l) => l.real.save.text);
const ok = (w) => known.has(w) || names.includes(w) || [...w].every((c) => known.has(c)), extra = (t) => segment(kit.reduce((s, k) => s.replaceAll(k.replace(/[。？！]$/, ''), ''), t), (w) => known.has(w) || names.includes(w)).filter((w) => !ok(w));
const SYS = `Ты носитель путунхуа из Ханчжоу и сценарист. Напиши живой разговор, 10–14 реплик. Анна (ученица) говорит ТОЛЬКО словами из списка и заученными фразами, просто, но естественно, и добивается цели. Собеседник отвечает так, как говорят в жизни: коротко, с частицами, без подлежащего, с бытовыми словами; у него на реплику не больше 3 слов, незнакомых Анне, и они понятны из ситуации. Обязательно: одна заминка (Анна не поняла или услышала не то) и договорённость в конце. Никаких учебниковых фраз. Говорят только герои курса: ${plan.cast.map((c) => `${c.ru} (${c.name}): ${c.who}`).join('; ')}; новых имён не придумывай.
Пиньинь: словарные тоны, 一 всегда yī, 不 всегда bù, эризация r, нейтральный тон без знака. Числа иероглифами.
Только JSON, внутри строк кавычки «»: {"lines":[{"who":"Анна|имя по-русски","text":"","py":"","ru":"живой перевод"}],"listen":[{"w":"незнакомое слово собеседника","py":"","ru":""}],"result":"о чём договорились, по-русски"}`;
let note = '', best;
for (let k = 1; k <= 3; k++) {
  const r = await askClaude({ system: SYS, user: `СЦЕНА ${id}: ${day.title}. ${day.scene}\nЦЕЛЬ УРОКА: ${day.l.real.can}\nНЕ ПО ПЛАНУ: ${day.l.real.twist}\nСОБЕСЕДНИКИ ГОВОРЯТ ПРИМЕРНО ТАК: ${day.l.real.hear.map((h) => h.text).join(' / ')}\nНОВЫЕ СЛОВА ДНЯ (возьми большую часть): ${day.words.map((w) => w.w).join(' ')}\nЗАУЧЕННЫЕ ФРАЗЫ АННЫ: ${kit.join(' / ')}\nСЛОВА АННЫ: ${[...known].join(' ')}${note}`, model: 'opus' });
  const j = parseJson(r.text).json, bad = [];
  for (const [i, l] of j.lines.entries()) if (l.who === 'Анна' && extra(l.text).length) bad.push(`реплика ${i + 1} Анны «${l.text}»: ещё не знает ${extra(l.text).join(' ')}`);
  bad.push(...pinyinIssues(j.lines.map((l, i) => ({ where: `реплика ${i + 1}`, text: l.text, py: l.py }))).filter((x) => x.level === 'error').map((x) => x.what));
  console.log(`попытка ${k}: ${Math.round(r.ms / 1000)} с, замечаний ${bad.length}`, bad.join(' | '));
  if (!best || bad.length < best.bad.length) best = { j, bad };
  if (!bad.length) break;
  note = `\n\nПрошлый вариант:\n${JSON.stringify(j)}\nИсправь только это:\n${bad.join('\n')}`;
}
const out = { day: id, title: day.title, scene: day.scene, goal: day.l.real.can, ...best.j, issues: best.bad, used: day.words.filter((w) => best.j.lines.some((l) => l.text.includes(w.w))).map((w) => w.w) };
fs.mkdirSync('probes/content/samples', { recursive: true });
fs.writeFileSync(`probes/content/samples/talk-${id}.json`, JSON.stringify(out, null, 1) + '\n');
out.lines.forEach((l) => console.log(`${l.who}: ${l.text} | ${l.py} | ${l.ru}`));
console.log('на слух:', out.listen.map((x) => `${x.w} ${x.ru}`).join(', '), '\nитог:', out.result, '\nновых слов дня использовано', out.used.length, 'из', day.words.length);
