// Автопроверки урока (проба 0.4). Ничего не исправляет: каждое расхождение — запись { level, where, what }.
//   error  — урок в таком виде брать нельзя;  review — должен посмотреть человек;  info — к сведению.
//   node probes/content/check.mjs <файл.json>

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pinyin } from 'pinyin-pro';

export const han = (s) => (String(s ?? '').match(/\p{Script=Han}/gu) || []).join('');
const MARK = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 };
const VOWEL = 'aeiouü';

/** Строка пиньиня → слоги «hao3». Слитные слова режутся по списку всех слогов; не разобралось — null. */
export function syllables(py) {
  const out = [];
  for (const word of String(py ?? '').normalize('NFC').toLowerCase().replace(/[’']/g, ' ').split(/[^\p{L}\p{M}]+/u).filter(Boolean)) {
    const letters = [];
    for (const ch of word.normalize('NFD')) {
      if (MARK[ch]) letters.at(-1).t = MARK[ch];
      else if (ch === '\u0308') letters.at(-1).c = 'ü';
      else letters.push({ c: ch, t: 0 });
    }
    const parts = split(letters);
    if (!parts) return null;
    out.push(...parts);
  }
  return out;
}
const INI = ['zh', 'ch', 'sh', ...'bpmfdtnlgkhjqxrzcsyw'];
const FIN = new Set('a o e ai ei ao ou an en ang eng er i ia ie iao iu ian in iang ing iong u ua uo uai ui uan un uang ong ü üe ue üan ün'.split(' '));
function isSyl(s) {
  const r = s.length > 2 && s.endsWith('r') && s !== 'er' ? s.slice(0, -1) : s; // эризация
  if (['er', 'a', 'o', 'e', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'ng', 'm'].includes(r)) return true;
  const i = INI.find((x) => r.startsWith(x));
  return !!i && FIN.has(r.slice(i.length));
}
function split(L) { // самый длинный слог вперёд, с возвратом; в слоге не больше одного знака тона
  if (!L.length) return [];
  for (let n = Math.min(7, L.length); n > 0; n--) {
    const a = L.slice(0, n), s = a.map((x) => x.c).join(''), tones = a.filter((x) => x.t);
    if (!isSyl(s) || tones.length > 1) continue;
    // По правилам письма слог внутри слова, начинающийся с гласной, отделяют апострофом, значит разрез перед гласной неверен.
    if (n < L.length && VOWEL.includes(L[n].c)) continue;
    const rest = split(L.slice(n));
    if (rest) return [s + (tones[0]?.t || 5), ...rest];
  }
  return null;
}

/** Эризация: 哪儿 → nar3. Склеиваем 儿 с предыдущим слогом, если слогов на один меньше, чем иероглифов. */
const mergeEr = (text, syl) => {
  const h = [...han(text)], out = [];
  syl.forEach((s, i) => { if (h[i] === '儿' && i && /^er/.test(s) && !['女', '幼', '婴'].includes(h[i - 1])) out[out.length - 1] = out.at(-1).replace(/(\d)$/, 'r$1'); else out.push(s); });
  return out;
};
const byPro = (text) => mergeEr(text, pinyin(han(text), { toneType: 'num', type: 'array', toneSandhi: false }).map((s) => s.replace(/0$/, '5').replace(/v/g, 'ü')));

/** Второе мнение: pypinyin одним запуском на все строки. Нет Python — честно null, а не «совпало». */
export function byPypinyin(texts) {
  const py = path.join(process.env.CHINESE_COURSE_DATA || 'D:\\chinese-course-data', 'venvs', 'main', 'Scripts', 'python.exe');
  const code = "import sys,json\nfrom pypinyin import lazy_pinyin,Style\nt=json.loads(sys.stdin.buffer.read())\nsys.stdout.buffer.write(json.dumps([lazy_pinyin(x,style=Style.TONE3,neutral_tone_with_five=True,v_to_u=True,tone_sandhi=False) if x else [] for x in t]).encode())";
  const r = spawnSync(py, ['-c', code], { input: JSON.stringify(texts.map(han)), maxBuffer: 1e8, windowsHide: true });
  if (r.status !== 0) return null;
  const raw = JSON.parse(r.stdout.toString());
  return raw.map((s, i) => mergeEr(texts[i], s));
}

/** Все пары «иероглифы + пиньинь» урока с адресом. */
function pairs(l) {
  const out = [];
  (l.dialogue || []).forEach((d, i) => out.push({ where: `диалог ${i + 1}`, text: d.text, py: (d.tokens || []).map((t) => t.py).join(' ') }));
  (l.grammar || []).forEach((g) => (g.examples || []).forEach((e, k) => out.push({ where: `грамматика ${g.id}, пример ${k + 1}`, text: e.text, py: e.py })));
  (l.words || []).forEach((w) => { out.push({ where: `слово ${w.w}`, text: w.w, py: w.py, word: true }); if (w.example) out.push({ where: `слово ${w.w}, пример`, text: w.example.text, py: w.example.py }); });
  return out;
}

/** Слова текста жадно по словарю: для примеров, где модель не дала разметку. */
export function segment(text, has) {
  const out = [], h = String(text).split(/[^\p{Script=Han}]+/u).filter(Boolean);
  for (const run of h) for (let i = 0; i < run.length;) { let n = Math.min(5, run.length - i); while (n > 1 && !has(run.slice(i, i + n))) n--; out.push(run.slice(i, i + n)); i += n; }
  return out;
}

/** Только пиньинь: список { where, text, py } против двух словарей. Нужен там, где нет целого урока. */
export function pinyinIssues(list, second = byPypinyin) {
  const b2 = second(list.map((p) => p.text)), out = [];
  if (!b2) return [{ level: 'error', where: 'пиньинь', what: 'pypinyin недоступен: второй проверки не было' }];
  list.forEach((p, i) => {
    // Латиница внутри фразы (bug, HR, APP) в пиньине повторяется как есть и не проверяется.
    const latin = new Set((p.text.match(/[A-Za-z]+/g) || []).map((x) => x.toLowerCase()));
    const me = syllables(String(p.py).split(/\s+/).filter((w) => !latin.has(w.replace(/[^A-Za-z]/g, '').toLowerCase()) || /[^\x00-\x7F]/.test(w)).join(' '));
    if (!me) return out.push({ level: 'error', where: p.where, what: `«${p.text}»: пиньинь не разбирается: ${p.py}` });
    const mine = mergeEr(p.text, me), a = byPro(p.text), b = b2[i];
    if (mine.length !== a.length) return out.push({ level: 'error', where: p.where, what: `«${p.text}»: слогов ${mine.length}, нужно ${a.length}: ${p.py}` });
    mine.forEach((s, k) => {
      if (s === a[k] || s === b[k]) return;
      const soft = s.slice(0, -1) === a[k].slice(0, -1) && (s.endsWith('5') || a[k].endsWith('5'));
      // У иероглифа есть такое чтение (得 děi, 着 zháo, 教 jiāo): словарь по соседям не угадал, это спор, а не ошибка.
      const ch = [...han(p.text)].filter((c, n, h) => !(c === '儿' && n && s.includes('r')))[k], can = pinyin(ch || '', { multiple: true, type: 'array', toneType: 'num' }).map((x) => x.replace(/0$/, '5').replace(/v/g, 'ü'));
      out.push({ level: soft || can.includes(s.replace(/r(\d)$/, '$1')) ? 'review' : 'error', where: p.where, text: p.text, k, ch, got: s, dict: [...new Set([a[k], b[k]])], what: `«${p.text}», слог ${k + 1}: ${s}, словари ${a[k]} и ${b[k]}` });
    });
  });
  return out;
}

export function checkLesson(l, { hsk, spec, second = byPypinyin }) {
  const issues = [], add = (level, where, what) => issues.push({ level, where, what });
  const stat = {};
  const dlg = l.dialogue || [], names = (l.characters || []).map((c) => c.name);

  // 1. Форма
  if (dlg.length < 8 || dlg.length > 16) add('error', 'диалог', `реплик ${dlg.length}, нужно 8–16`);
  const ids = new Set((l.characters || []).map((c) => c.id));
  if (ids.size < 2 || ids.size > 3) add('error', 'персонажи', `персонажей ${ids.size}, нужно 2–3`);
  dlg.forEach((d, i) => {
    const w = `диалог ${i + 1}`;
    if (!ids.has(d.speaker)) add('error', w, `неизвестный персонаж ${d.speaker}`);
    if (!d.ru?.trim()) add('error', w, 'нет перевода');
    if (han((d.tokens || []).map((t) => t.w).join('')) !== han(d.text)) add('error', w, `разметка слов не складывается в реплику: ${(d.tokens || []).map((t) => t.w).join('|')} / ${d.text}`);
    if (/[,.!?;:]/.test(d.text)) add('review', w, 'европейская пунктуация вместо китайской: ' + d.text);
    if (/[A-Za-z0-9]/.test(d.text)) add('error', w, 'латиница или цифры в реплике: ' + d.text);
  });

  // 2. Пиньинь против двух независимых словарей
  const P = pairs(l), b2 = second(P.map((p) => p.text));
  if (!b2) add('error', 'пиньинь', 'pypinyin недоступен: второй проверки не было');
  // Официальное чтение слов HSK, разложенное по слогам текста: 多少 duōshao, 朋友 péngyou.
  const official = (text) => segment(text, (w) => hsk.py?.has(w)).flatMap((w) => {
    const all = (hsk.py?.get(w) || []).map((p) => mergeEr(w, syllables(p) || [])), n = mergeEr(w, [...w].map(() => 'x1')).length;
    return Array.from({ length: n }, (_, k) => new Set(w.length > 1 ? all.filter((s) => s.length === n).map((s) => s[k]) : []));
  });
  stat.syllables = 0; stat.pinyinBoth = 0; stat.pinyinOne = 0;
  P.forEach((p, i) => {
    const me = syllables(p.py);
    if (!me) return add('error', p.where, `пиньинь не разбирается на слоги: ${p.py}`);
    const a = byPro(p.text), b = b2?.[i] || a;
    const mine = mergeEr(p.text, me);
    stat.syllables += a.length;
    if (mine.length !== a.length) return add('error', p.where, `слогов ${mine.length}, а иероглифов на ${a.length}: ${p.text} / ${p.py}`);
    const off = official(p.text);
    mine.forEach((s, k) => {
      if (off[k]?.has(s) || s === 'yi1' && a[k] === 'yi1' || s === 'bu4' && a[k] === 'bu4') return; // 一 и 不 пишем словарным тоном
      const no = (a[k] !== s) + (b[k] !== s);
      if (!no) return;
      // Оба словаря против: скорее всего ошибка урока. Один против: спор словарей, решает человек.
      stat[no === 2 ? 'pinyinBoth' : 'pinyinOne']++;
      const soft = s.slice(0, -1) === a[k].slice(0, -1) && (s.endsWith('5') || a[k].endsWith('5'));
      add(no === 2 && !soft ? 'error' : 'review', p.where, `«${p.text}», слог ${k + 1}: в уроке ${s}, pinyin-pro ${a[k]}, pypinyin ${b[k] ?? '—'}`);
    });
  });

  // 3. Уровень слов
  const known = new Set(spec.known.split(/\s+/)), level = (w) => hsk.exam.get(w);
  const inList = (w) => known.has(w) || names.includes(w) || (level(w) ?? 99) <= spec.level;
  /** Слово из списка целиком или составленное из знакомых слов (两杯, 不想). */
  const okWord = (w) => inList(w) || (w.length > 1 && segment(w, inList).every(inList));
  const declared = new Set((l.words || []).map((w) => w.w)), used = new Set(), above = new Map();
  const note = (w, where) => { used.add(w); if (!okWord(w)) above.set(w, [...(above.get(w) || []), where]); };
  dlg.forEach((d, i) => (d.tokens || []).forEach((t) => han(t.w) && note(han(t.w), `диалог ${i + 1}`)));
  const has = (w) => inList(w) || declared.has(w) || hsk.exam.has(w);
  P.filter((p) => !p.where.startsWith('диалог') && !p.word).forEach((p) => segment(p.text, has).forEach((w) => note(w, p.where)));
  for (const [w, where] of above) add(declared.has(w) ? 'review' : 'error', where[0], `слово «${w}» (${level(w) ? 'HSK ' + level(w) : 'нет в списке HSK'}) выше уровня ${spec.level}${declared.has(w) ? ', но объявлено в словах урока' : ' и не объявлено'}`);
  const inDialogue = dlg.map((d) => d.text).join('|');
  for (const w of l.words || []) {
    if (!inDialogue.includes(w.w)) add('error', `слово ${w.w}`, 'не встречается в диалоге');
    if (known.has(w.w)) add('info', `слово ${w.w}`, 'уже известно, но подано как новое');
    const real = level(w.w); if (real && real !== w.hsk) add('review', `слово ${w.w}`, `пометка HSK ${w.hsk}, по списку ${real}`);
  }
  const isNew = [...used].filter((w) => !known.has(w) && !names.includes(w) && !declared.has(w) && !segment(w, (x) => known.has(x) || declared.has(x)).every((x) => known.has(x) || declared.has(x) || names.includes(x)));
  if (isNew.length) add('review', 'слова', `новые для ученика, но не объявлены: ${isNew.join(', ')}`);
  stat.words = declared.size; stat.usedWords = used.size; stat.above = above.size;

  // 4. Грамматика действительно есть в диалоге
  if ((l.grammar || []).length < spec.grammar.length) add('error', 'грамматика', `конструкций ${(l.grammar || []).length}, задано ${spec.grammar.length}`);
  for (const g of l.grammar || []) {
    const hit = (g.lines || []).filter((n, k) => g.anchor?.[k] && dlg[n]?.text.includes(g.anchor[k]));
    if (hit.length < (g.lines || []).length) add('error', `грамматика ${g.id}`, `фрагмент не найден в указанной реплике (${hit.length} из ${(g.lines || []).length})`);
    if (hit.length < 2) add('review', `грамматика ${g.id}`, `«${g.pattern}» встречается в диалоге меньше двух раз`);
    const n = (g.examples || []).length; if (n < 3 || n > 5) add('error', `грамматика ${g.id}`, `примеров ${n}, нужно 3–5`);
    if (!g.mistakes?.length) add('error', `грамматика ${g.id}`, 'нет частых ошибок');
    for (const m of g.mistakes || []) if (han(m.wrong) === han(m.right)) add('error', `грамматика ${g.id}`, `«неверно» и «верно» совпадают: ${m.wrong}`);
    if (g.exercise) exercise(g.exercise, `грамматика ${g.id}, упражнение`); else add('error', `грамматика ${g.id}`, 'нет мини-упражнения');
  }

  // 5. У упражнений есть однозначный ответ
  function exercise(e, where) {
    const items = e.items || [], ans = String(e.answer ?? '');
    if (!ans) return add('error', where, 'нет ответа');
    if (['choice', 'gap', 'listen'].includes(e.type) && items.length && !items.map(String).includes(ans)) add('error', where, `ответа «${ans}» нет среди вариантов`);
    if (new Set(items.map(String)).size !== items.length && e.type !== 'order') add('error', where, 'варианты повторяются');
    if (e.type === 'order' && [...han(items.join(''))].sort().join('') !== [...han(ans)].sort().join('')) add('error', where, `ответ не собирается из слов: ${items.join(' ')} → ${ans}`);
  }
  (l.exercises || []).forEach((e, i) => exercise(e, `упражнение ${i + 1}`));
  const types = new Set((l.exercises || []).map((e) => e.type)); stat.exercises = (l.exercises || []).length; stat.types = types.size;
  if (types.size < 5) add('review', 'упражнения', `разных типов ${types.size}, хотели 5`);
  return { stat, issues };
}

if (process.argv[1]?.endsWith('check.mjs')) {
  const { loadHsk } = await import('./hsk.mjs');
  const { meta, lesson } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const r = checkLesson(lesson, { hsk: loadHsk(), spec: meta.spec });
  console.log(JSON.stringify(r.stat));
  for (const lv of ['error', 'review', 'info']) { const a = r.issues.filter((x) => x.level === lv); console.log(`${lv}: ${a.length}`); a.forEach((x) => console.log(`  ${x.where}: ${x.what}`)); }
}
