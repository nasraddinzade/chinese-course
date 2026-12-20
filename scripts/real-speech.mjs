// Живая речь в плане курса.   node scripts/real-speech.mjs
// 1) Редактор-носитель проверяет сцены: так ли это бывает в жизни, хватает ли работы и договорённостей.
// 2) У каждого урока появляется real: чего добиться в разговоре, что ответят на самом деле, что пойдёт не так.
// Пиньинь фраз сверяется двумя словарями, как в уроках. Результат кэшируется и вливается в curriculum.json сборкой.

import fs from 'node:fs';
import path from 'node:path';
import { askClaude, parseJson, DATA_DIR } from '../probes/content/claude.mjs';
import { han, pinyinIssues } from '../probes/content/check.mjs';

const CACHE = path.join(DATA_DIR, 'curriculum'), JSON_ONLY = 'Отвечай только валидным JSON, без пояснений и markdown. Внутри строк вместо прямых кавычек ставь «».';
const plan = JSON.parse(fs.readFileSync('content/zh/curriculum.json', 'utf8'));
const LEARNER = 'Ученик: Рамин, разработчик, с нуля. Цель: быть готовым к настоящей речи, а не к учебнику. Поговорить с людьми на улице, решить бытовой вопрос, договориться, поговорить с коллегами по работе в IT.';

async function step(name, system, user, check, tries = 3) {
  const file = path.join(CACHE, name + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  let note = '';
  for (let k = 1; ; k++) {
    const r = await askClaude({ system: system + '\n' + JSON_ONLY, user: user + note, model: 'opus' }), j = parseJson(r.text).json, bad = check(j);
    console.log(`${name}: ${Math.round(r.ms / 1000)} с, замечаний ${bad.length}`, bad.slice(0, 5).join(' | '));
    if (!bad.length || k === tries) { j._issues = bad; fs.writeFileSync(file, JSON.stringify(j)); return j; }
    note = `\n\nПрошлый ответ:\n${JSON.stringify(j)}\n\nПроверка нашла ошибки, исправь их и пришли весь ответ:\n${bad.slice(0, 40).join('\n')}`;
  }
}

// ---- 1. Жизненность сцен ----
const ids = new Set(plan.lessons.flatMap((l) => l.days.map((d) => d.id)));
const audit = await step('5-audit',
  `Ты носитель, живёшь в Ханчжоу, работаешь в IT и преподаёшь китайский иностранцам. ${LEARNER}
Проверь сцены курса: бывает ли так в Китае сегодня, есть ли у героя цель, приходится ли о чём-то договариваться. Предложи замены только там, где сцена надуманная, пустая или повторяет другую, и где можно добавить рабочий разговор программиста (созвон, сроки, ошибка в программе, просьба о помощи, отпуск, зарплата) или договорённость. Не больше 16 замен. Слова и грамматика дня уже назначены, новая сцена должна им подходить. Не меняй день, если он и так хорош.`,
  plan.lessons.map((l) => l.days.map((d) => `${d.id} [${l.topic}] ${d.title}. ${d.scene} | слова: ${d.words.map((w) => w.w).join(' ')}`).join('\n')).join('\n') + '\n\nСхема: {"changes":[{"day":"12.1","title":"","scene":"1 предложение","why":""}]}',
  (j) => (j.changes || []).flatMap((c) => [!ids.has(c.day) && `нет дня ${c.day}`, !c.scene && `${c.day}: нет сцены`].filter(Boolean)).concat((j.changes || []).length > 16 ? ['больше 16 замен'] : []));
const scene = new Map(audit.changes.map((c) => [c.day, c]));

// ---- 2. Живая речь по урокам ----
const blocks = [[1, 14], [15, 22], [23, 40], [41, 55], [56, 70]];
const realFor = (name, L, facts = () => '') => { const a = L[0].n;
  return step(name,
    `Ты носитель путунхуа, живёшь в Ханчжоу. ${LEARNER}
Для каждого урока опиши живой разговор:
- can: что ученик сможет сделать после урока, одно конкретное действие с результатом («снять комнату и сбить цену на 200 юаней»), по-русски;
- hear: 3 реплики, которые ему действительно скажут в этой ситуации. Именно так, как говорят: коротко, с частицами (啊 呢 吧 嘛 呗 啦), с пропуском подлежащего, бытовыми словами (咋 行 成 得嘞 没事儿). Слова могут быть выше уровня: эти фразы учатся на слух, а не для ответа. Не выдумывай сленг, которого не говорят;
- twist: что обычно идёт не по плану (не поняли, нет в наличии, другая цена, просят то, чего ждать не стоило), по-русски;
- save: одна фраза, которой ученик выкрутится, простая, из слов его уровня или заученная целиком.
${a === 1 ? 'В уроках 1–6 save это набор выживания, каждая фраза нужна везде: не понял, повторите, медленнее, как это сказать, напишите, я учу китайский.' : ''}
Пиньинь: словарные тоны, 一 всегда yī, 不 всегда bù, эризация с r на конце слога, нейтральный тон без знака. Числа пиши иероглифами, не цифрами. Латинские слова (bug, HR) в пиньине повторяй как есть.`,
    `УРОКИ:\n${L.map((l) => `${l.n}. ${l.title} [${l.topic}]\n${l.days.map((d) => `  ${(scene.get(d.id) || d).title}: ${(scene.get(d.id) || d).scene}`).join('\n')}${facts(l)}`).join('\n')}\n\nСхема: {"lessons":[{"n":${a},"can":"","hear":[{"text":"","py":"","ru":"","who":"кто говорит"}],"twist":"","save":{"text":"","py":"","ru":""}}]}`,
    (j) => {
      const bad = [], got = new Set((j.lessons || []).map((l) => l.n));
      for (const l of L) if (!got.has(l.n)) bad.push(`нет урока ${l.n}`);
      for (const l of j.lessons || []) {
        if (!l.can || !l.twist || !l.save?.text || l.hear?.length !== 3) bad.push(`урок ${l.n}: заполнено не всё`);
        for (const h of [...(l.hear || []), l.save]) if (h && !han(h.text)) bad.push(`урок ${l.n}: нет иероглифов`);
      }
      const all = (j.lessons || []).flatMap((l) => [...(l.hear || []), l.save].filter(Boolean).map((h) => ({ where: `урок ${l.n}`, text: h.text, py: h.py })));
      return bad.concat(pinyinIssues(all).filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.what}`));
    });
};
const real = await Promise.all(blocks.map(([a, b]) => realFor(`6-real-${a}`, plan.lessons.filter((l) => l.n >= a && l.n <= b))));

// ---- Правило Рамина: сказал бы это человек с телефоном? ----
const at = new Map(plan.lessons.flatMap((l) => l.days.flatMap((d) => d.words.map((w) => [w.w, { day: d.id, hsk: w.hsk }]))));
const lv = (d) => plan.lessons[Number(d.split('.')[0]) - 1].hsk, dayNo = (d) => { const [a, b] = d.split('.').map(Number); return a * 2 + b; };
const modern = await step('8-modern',
  `Ты носитель, живёшь в Ханчжоу, работаешь в IT. ${LEARNER}
У Рамина всегда есть интернет и местная SIM или eSIM. Он ни в одной стране не спрашивает дорогу: ходит по GPS и картам. Найди ВСЕ сцены, которые остались от старых учебников, то есть где человек с телефоном не стал бы этого говорить: спросить дорогу, купить карту города, узнать расписание у прохожего, заказать столик или такси звонком, записать телефон на бумажке и подобное. Замени их.
Хорошие замены: то, что телефон не решает. Объяснить водителю Didi или курьеру, где ты стоишь (точка на карте неточная), найти нужный вход, корпус, этаж, договориться о месте встречи, навигатор завёл не туда и охранник не пускает, выход из метро закрыт. Слова направлений остаются и нужны именно там.
Ещё: покупка SIM или eSIM должна быть в самом начале курса (урок 2, день 1: цифры и номер подходят), а урок 29 тогда про смену тарифа и проблемы со связью.
Тема урока (topic) может остаться прежней, название урока при нужде измени. Новая сцена должна подходить словам и грамматике дня.
moves: слова, которые по смыслу нужны раньше, чем стоят (например, 几 нужно с первого вопроса «сколько»). Переносить только на более ранний день того же уровня, не больше 15 слов, не больше 3 на один день.`,
  plan.lessons.map((l) => `${l.n}. ${l.title} [${l.topic}] HSK ${l.hsk}\n` + l.days.map((d) => { const c = scene.get(d.id) || d; return `  ${d.id} ${c.title}. ${c.scene} | слова: ${d.words.map((w) => w.w).join(' ')} | грамматика: ${d.grammar.map((g) => plan.grammar.find((x) => x.id === g).pattern).join('; ')}`; }).join('\n')).join('\n') + '\n\nСхема: {"changes":[{"day":"8.1","title":"","scene":"1 предложение","why":""}],"titles":[{"n":8,"title":""}],"moves":[{"w":"几","to":"2.1"}]}',
  (j) => {
    const bad = []; for (const c of j.changes || []) if (!ids.has(c.day) || !c.scene || !c.title) bad.push(`замена ${c.day}: нет дня, названия или сцены`);
    for (const d of ['8.1', '8.2', '2.1']) if (!(j.changes || []).some((c) => c.day === d)) bad.push(`день ${d} не заменён`);
    const per = {}; for (const m of j.moves || []) { const w = at.get(m.w); if (!w) bad.push(`«${m.w}» нет в плане`); else if (!ids.has(m.to) || lv(m.to) !== w.hsk || dayNo(m.to) >= dayNo(w.day)) bad.push(`«${m.w}»: стоит в ${w.day}, в ${m.to} нельзя (другой уровень или не раньше)`); else if ((per[m.to] = (per[m.to] || 0) + 1) > 3) bad.push(`день ${m.to}: больше 3 переносов`); }
    return bad;
  });
for (const c of modern.changes) scene.set(c.day, c);
const touched = [...new Set(modern.changes.map((c) => Number(c.day.split('.')[0])))].sort((a, b) => a - b);
for (const t of modern.titles || []) plan.lessons[t.n - 1].title = t.title;
real.push(await realFor('9-real-modern', plan.lessons.filter((l) => touched.includes(l.n))));

// ---- Правки по исследованию: research_notes. Факт без ссылки из заметок в план не попадает ----
const NOTES = 'research_notes/Жизнь в Китае для иностранца/';
const TOPICS = { svyaz_i_platezhi: 'связь, номер телефона, оплата, банк', zhilyo_i_dokumenty: 'жильё, хозяева, агенты, регистрация, документы, ремонт, соседи', eda_pokupki_dostavka: 'еда, рынок, магазины, одежда, доставка, посылки', transport_i_poezdki: 'Didi, метро, поезда, отели, храмы и парки, самолёты', rabota_v_it: 'работа, чаты, созвоны, отпуск, релизы, собеседования', zdorovye_i_etiket: 'врач, аптека, гости, праздники, соседи, аварии, потерянные вещи, общение' };
const brief = () => plan.lessons.map((l) => `${l.n}. ${l.title} [${l.topic}] HSK ${l.hsk}\n` + l.days.map((d) => { const c = scene.get(d.id) || d; return `  ${d.id} ${c.title}. ${c.scene} | слова: ${d.words.map((w) => w.w).join(' ')}`; }).join('\n')).join('\n');
const research = await Promise.all(Object.entries(TOPICS).map(([f, about]) => { const text = fs.readFileSync(`${NOTES}${f}.md`, 'utf8');
  return step(`11-research-${f}`, `Ты редактор курса китайского. ${LEARNER}
Перед тобой заметки исследования о жизни в Китае и план курса. Твоя область: ${about}. Другие области не трогай.
changes: исправь сцены, которые противоречат фактам, и оживи пустые настоящими подробностями из заметок (заминка, отказ, правило). Не меняй то, что и так верно. Новая сцена подходит словам дня; герои курса те же; не больше 12 замен.
know: 1–2 тонкости на урок твоей области, по-русски, одна фраза, полезная человеку, который приедет жить. Только то, что прямо сказано в заметках.
У каждой правки и тонкости url: ссылка из заметок, где это написано, скопированная точно. basis: official (правило), press (новость), guide (путеводитель, блог), people (рассказ человека). Строки с пометками composed, [R], [MK], UNSOURCED фактом не считаются.`,
  `ПЛАН:\n${brief()}\n\nЗАМЕТКИ:\n${text}\n\nСхема: {"changes":[{"day":"2.1","title":"","scene":"1 предложение","why":"","url":"","basis":"press"}],"know":[{"n":2,"fact":"","url":"","basis":"guide"}]}`,
  (j) => [...(j.changes || []), ...(j.know || [])].flatMap((x) => [!text.includes(x.url) && `ссылки нет в заметках: ${x.url} (${x.day || x.n})`, x.day && !ids.has(x.day) && `нет дня ${x.day}`, x.day && !x.scene && `${x.day}: нет сцены`, x.n && !x.fact && `урок ${x.n}: пустая тонкость`].filter(Boolean))); }));
const clash = new Map(); for (const r of research) for (const c of r.changes || []) clash.set(c.day, [...(clash.get(c.day) || []), c]);
for (const [d, cs] of clash) if (cs.length > 1) console.log(`день ${d}: правки из ${cs.length} областей, взята первая: ${cs.map((c) => c.title).join(' / ')}`);
for (const [d, [c]] of clash) scene.set(d, c);
const KNOW = new Map(); for (const r of research) for (const k of r.know || []) KNOW.set(k.n, [...(KNOW.get(k.n) || []), { fact: k.fact, url: k.url, basis: k.basis }]);
const fixed = [...new Set([...clash.keys()].map((d) => Number(d.split('.')[0])))].sort((a, b) => a - b);
const parts = []; for (let i = 0; i < fixed.length; i += 15) parts.push(fixed.slice(i, i + 15));
real.push(...await Promise.all(parts.map((ns, i) => realFor(`12-real-research-${i + 1}`, plan.lessons.filter((l) => ns.includes(l.n)), (l) => (KNOW.get(l.n) || []).map((k) => `\n  факт: ${k.fact}`).join('')))));
// Правила живой речи для всех будущих диалогов
const speechText = fs.readFileSync(`${NOTES}zhivaya_rech.md`, 'utf8');
const speech = await step('13-speech', `Ты редактор диалогов курса китайского. ${LEARNER}
Из заметок о живой речи сделай правила для автора диалогов: 15–25 пунктов. book: как в учебнике, say: как говорить ученику, hear: что он услышит, when: ситуация, по-русски. Речь Ханчжоу: 哪里, 这里, 一点 вместо 哪儿, 这儿, 一点儿. Помеченное [MK] бери только с basis "unverified". url копируй из заметок точно; для unverified оставь пустым.`,
  `ЗАМЕТКИ:\n${speechText}\n\nСхема: {"rules":[{"book":"","say":"","hear":"","when":"","url":"","basis":"people"}]}`,
  (j) => (j.rules || []).flatMap((r) => (r.basis !== 'unverified' && !speechText.includes(r.url) || (r.basis !== 'unverified' && !r.url) ? [`ссылки нет в заметках: ${r.url} (${r.say})`] : [])).concat((j.rules || []).length < 12 ? ['правил меньше 12'] : []));

// ---- Надписи: приложения и вывески, которые надо узнавать глазами ----
const screens = await Promise.all([[1, 35], [36, 70]].map(([a, b]) => { const L = plan.lessons.filter((l) => l.n >= a && l.n <= b); return step(`10-screen-${a}`,
  `Ты носитель, живёшь в Ханчжоу, хорошо знаешь китайские приложения. ${LEARNER}
Для каждого урока дай 3–5 коротких надписей, которые человек действительно видит в этой ситуации: кнопки и статусы в 高德地图, 滴滴, 微信, 支付宝, 美团, 淘宝, 12306, 菜鸟, 钉钉 и 飞书, таблички в метро, больнице, магазине, банке. Только настоящие формулировки интерфейсов и табличек, которые ты уверенно помнишь, не придумывай. where: где это видно, по-русски. Надписи не повторяются между уроками. ${JSON_ONLY}
Пиньинь: словарные тоны, 一 всегда yī, 不 всегда bù. Без цифр.`,
  `${L.map((l) => `${l.n}. ${l.title}: ${l.days.map((d) => (scene.get(d.id) || d).scene).join(' ')}`).join('\n')}\n\nСхема: {"lessons":[{"n":${a},"screen":[{"text":"确认上车点","py":"quèrèn shàngchē diǎn","ru":"подтвердить место посадки","where":"Didi"}]}]}`,
  (j) => { const got = new Map((j.lessons || []).map((l) => [l.n, l.screen || []])), bad = L.filter((l) => (got.get(l.n)?.length || 0) < 3).map((l) => `урок ${l.n}: надписей меньше 3`);
    return bad.concat(pinyinIssues((j.lessons || []).flatMap((l) => l.screen.map((s) => ({ where: `урок ${l.n}`, text: s.text, py: s.py })))).filter((i) => i.level === 'error').map((i) => `${i.where}: ${i.what}`)); }); }));
const SCREEN = new Map(screens.flatMap((x) => x.lessons).map((l) => [l.n, l.screen]));

// ---- 3. Споры о чтении решает отдельный запрос, не зная, что предложил автор ----
const items = real.flatMap((x) => x.lessons).flatMap((l) => [...l.hear, l.save].map((h) => ({ l, h })));
const dispute = pinyinIssues(items.map(({ l, h }, i) => ({ where: String(i), text: h.text, py: h.py }))).filter((d) => d.level === 'review' && d.ch);
const verdict = dispute.length ? await step('7-readings', 'Ты фонетист, носитель путунхуа. Для каждого пункта выбери чтение указанного иероглифа в этой фразе. Нейтральный тон 5. Считается разговорная норма.',
  dispute.map((d, i) => `${i}. ${d.text} | иероглиф «${d.ch}», ${d.k + 1}-й слог | варианты: ${[...new Set([d.got, ...d.dict])].sort().join(', ')}`).join('\n') + '\n\nСхема: {"answers":["de5"]} — по одному на пункт, по порядку',
  (j) => (j.answers?.length === dispute.length ? [] : [`ответов ${j.answers?.length}, нужно ${dispute.length}`])) : { answers: [] };
const wrong = dispute.map((d, i) => ({ ...d, right: verdict.answers[i] })).filter((d) => d.right !== d.got);
console.log(`споров о чтении ${dispute.length}, автор ошибся в ${wrong.length}`);
for (const d of wrong) { const { h } = items[Number(d.where)]; (h.review ??= []).push(`${d.ch}: ${d.got}, должно быть ${d.right}`); console.log('  ', d.text, d.ch, d.got, '→', d.right); }

// ---- Вливаем в план ----
const R = new Map(real.flatMap((x) => x.lessons).map((l) => [l.n, l]));
for (const l of plan.lessons) {
  for (const d of l.days) { const c = scene.get(d.id); if (c) { d.title = c.title || d.title; d.scene = c.scene; } }
  const { can, hear, twist, save } = R.get(l.n); l.real = { can, hear, twist, save, screen: SCREEN.get(l.n) }; l.know = KNOW.get(l.n) || [];
}
// Ручные правки последними: их сделал человек, прочитав результат
const fix = JSON.parse(fs.readFileSync('content/zh/corrections.json', 'utf8')), hand = (n, starts) => { const l = plan.lessons[n - 1], i = l.know.findIndex((k) => k.fact.startsWith(starts)); if (i < 0) console.log(`ручная правка не нашла место: урок ${n}, «${starts}»`); return [l, i]; };
for (const c of fix.scenes) { const d = plan.lessons.flatMap((l) => l.days).find((x) => x.id === c.day); Object.assign(d, { title: c.title || d.title, scene: c.scene }); }
for (const c of fix.know_drop) { const [l, i] = hand(c.n, c.starts); if (i >= 0) l.know.splice(i, 1); }
for (const c of fix.know_edit) { const [l, i] = hand(c.n, c.starts); if (i >= 0) l.know[i] = { ...l.know[i], fact: c.fact }; }
for (const c of fix.know_add) plan.lessons[c.n - 1].know.push({ fact: c.fact, url: c.url, basis: c.basis });
plan.speech = speech.rules;
for (const m of modern.moves || []) { // слово целиком переезжает на более ранний день
  const from = plan.lessons.flatMap((l) => l.days).find((d) => d.words.some((w) => w.w === m.w)), to = plan.lessons.flatMap((l) => l.days).find((d) => d.id === m.to);
  if (from !== to) to.words.push(...from.words.splice(from.words.findIndex((w) => w.w === m.w), 1));
}
fs.writeFileSync('content/zh/curriculum.json', JSON.stringify(plan, null, 1) + '\n');
const left = real.flatMap((x) => x._issues);
console.log('сцен заменено', scene.size, '| уроков с живой речью', R.size, '| осталось замечаний', left.length); left.forEach((x) => console.log('  ', x));
console.log('исследование: сцен исправлено', clash.size, '| уроков с тонкостями', KNOW.size, '| правил речи', speech.rules.length);
[...clash].forEach(([d, [c]]) => console.log(`  ${d} ${c.title}: ${c.scene} (${c.why}) [${c.basis}]`));
console.log('уроков затронуто', touched.join(','), '| переносы:', (modern.moves || []).map((m) => `${m.w}→${m.to}`).join(' '));
