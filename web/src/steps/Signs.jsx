// Урок знаков письма: познакомиться, обвести, узнать, найти в живой фразе, нарисовать по памяти.
import { tr } from '../i18n.jsx';
import { useEffect, useMemo, useState } from 'react';
import { signs } from '@pack/web.jsx';
import { PartGlyph, Strokes } from '@pack/strokes.jsx';
import { api } from '../api.js';
import { play } from '../audio.js';
import { Bar, Kbd, Loading, Phrase, Speaker, useApp, useKeys, useLoad, mixed } from '../ui.jsx';

export const Sign = ({ c, size = 'm' }) => <span className={`zh ${size}`} lang="zh-CN">{c}</span>;
/** Что запоминать: части с подсветкой, картинка-подсказка, знакомые слова. */
export function SignFacts({ s }) {
  const parts = s.parts.filter((p) => p.ru);
  return <div className="signfacts">
    {parts.length > 0 && <ul className="signparts">{parts.map((p) => <li key={p.c}>{p.at >= 0 && s.split.includes(p.at) ? <PartGlyph s={s} at={p.at} /> : <Sign c={p.c} size="l" />}<span><Sign c={p.c} size="s" /> {p.ru}</span></li>)}</ul>}
    <p className="story">{s.story}</p>
    {s.words.length > 0 && <><p className="soft">{tr('Где вы его встретите:')}</p><ul className="signwords">{s.words.map((w) => <li key={w.w}><Speaker audio={w.audio} rate={1} label={tr('Слово {w}', { w: w.py })} /><Phrase x={w} size="s" plain show={{ force: true, reading: true }} /><span className="soft">{mixed(w.ru)}</span></li>)}</ul></>}
  </div>;
}

function Meet({ s, next }) {
  const [n, setN] = useState(0), say = () => play(s.audio), redo = () => setN((x) => x + 1);
  useEffect(() => { say(); }, []);
  useKeys({ Space: say, KeyR: redo, Enter: next });
  return <div className="signmeet"><div><Strokes c={s.c} again={n} /><p><button className="link" onClick={redo}>{tr('Показать ещё раз')}</button><Kbd>R</Kbd></p></div>
    <div><p className="signname"><b className="py">{s.py}</b><Speaker audio={s.audio} big rate={1} kbd={tr('пробел')} /></p><p className="mean">{s.ru}</p><SignFacts s={s} /><button className="main" onClick={next}>{tr('Обвести')}<Kbd>Enter</Kbd></button></div></div>;
}

/** Рисование. trace — по образцу, draw — по памяти: там важно, сколько было ошибок. */
export function Draw({ s, mode, next }) {
  const [res, setRes] = useState(null), [n, setN] = useState(0), [shown, setShown] = useState(false), ok = res != null && !shown && res <= Math.max(1, Math.floor(s.split.length / 3));
  const end = (m) => { setRes(m); play(s.audio); }, give = () => { setShown(true); setRes(99); play(s.audio); }, redo = () => { setShown(false); setRes(null); setN((x) => x + 1); };
  const go = () => next(mode === 'trace' ? true : ok);
  useKeys({ Space: () => play(s.audio), ...(res == null ? { KeyR: redo } : { Enter: go, KeyR: redo }) });
  return <div className="signdraw"><p className="prompt">{mode === 'trace' ? tr('Обведите черту за чертой, по порядку.') : tr('Нарисуйте по памяти: {ru}', { ru: s.ru })} <b className="py">{s.py}</b></p>
    <Strokes key={`${mode}${shown}`} c={s.c} mode={shown ? 'show' : mode} again={n} size={300} onDone={end} />
    <p className="soft">{res == null ? tr('Ведите мышью или пальцем. Если черта не та, программа подскажет.') : mode === 'trace' ? tr('Готово.') : shown ? tr('Ничего страшного, знак вернётся ещё раз.') : ok ? tr('Верно, вы его помните.') : tr('Почти. Подсказок понадобилось много, знак вернётся ещё раз.')}</p>
    <div className="row center">{res == null ? <button onClick={() => (mode === 'trace' ? next(true) : give())}>{mode === 'trace' ? tr('Пропустить') : tr('Не помню, показать')}</button> : <><button className="main" onClick={go}>{tr('Дальше')}<Kbd>Enter</Kbd></button><button onClick={redo}>{tr('Ещё раз')}<Kbd>R</Kbd></button></>}</div></div>;
}

/** Вопрос на узнавание. После ошибки показываем подсказку, а не просто верный ответ. */
export function SignQuestion({ q, onDone }) {
  const s = q.sign, [res, setRes] = useState(null), say = () => play(s.audio), next = () => res && onDone(res.ok);
  const pick = (v) => { if (res || !v) return; setRes({ ok: v === q.answer, chosen: v }); if (q.mode !== 'hear') say(); };
  const tiles = useMemo(() => (q.line ? [...q.line.text] : []), [q]);
  useEffect(() => { if (q.mode === 'hear') say(); }, []);
  useKeys({ Space: () => (q.mode === 'hear' || res) && say(), Enter: next, ...Object.fromEntries((q.options || []).map((o, i) => [`Digit${i + 1}`, () => pick(o.value)])) });
  if (q.mode === 'draw') return <Draw s={s} mode="draw" next={onDone} />;
  const cls = (v) => (res ? (v === q.answer ? 'right' : res.chosen === v ? 'wrong' : '') : '');
  return <div className="exercise signq">
    {q.mode === 'look' && <><p className="prompt">{tr('Что значит этот знак?')}</p><p className="center"><Sign c={s.c} size="xxl" /></p></>}
    {q.mode === 'hear' && <><p className="prompt">{tr('Какой знак вы услышали?')} <span className="soft">{s.ru}</span></p><p className="center"><Speaker audio={s.audio} big rate={1} kbd={tr('пробел')} label={tr('Послушать ещё раз')} /> <b className="py">{s.py}</b></p></>}
    {q.mode === 'find' && <><p className="prompt">{tr('Найдите во фразе знак: {ru}', { ru: s.ru })} <b className="py">{s.py}</b></p><p className="findline zh l" lang="zh-CN">{tiles.map((c, i) => (/\p{L}/u.test(c) ? <button key={i} className={cls(c)} onClick={() => pick(c)}>{c}</button> : <span key={i}>{c}</span>))}</p></>}
    {q.options && <div className={`options ${q.mode === 'hear' ? 'across glyphs' : ''}`}>{q.options.map((o, i) => <button key={o.value} disabled={!!res} className={cls(o.value)} onClick={() => pick(o.value)}><Kbd>{i + 1}</Kbd>{o.glyph ? <Sign c={o.glyph} size="xl" /> : <span>{o.label}</span>}</button>)}</div>}
    <div className="verdict" aria-live="polite">{res && <><p className={res.ok ? 'good' : 'bad'}><b>{res.ok ? tr('Верно.') : tr('Нет.')}</b> <Sign c={s.c} size="s" /> <span className="py">{s.py}</span>, {s.ru}</p>
      {q.line && <p><Phrase x={q.line} size="s" plain show={{ force: true, reading: true }} /> <span className="soft">{mixed(q.line.ru)}</span></p>}{!res.ok && <p>{s.story}</p>}<button className="main" onClick={next}>{tr('Дальше')}<Kbd>Enter</Kbd></button></>}</div></div>;
}

/** Порядок: два знака, сразу проверка по ним, ещё два… Потом все вперемешку: на слух, во фразе, по памяти. */
export function lessonPages({ batch, questions }) {
  const of = (m, id) => questions.find((q) => q.mode === m && q.ref === id), out = [];
  batch.forEach((s, i) => { out.push({ kind: 'meet', s }, { kind: 'trace', s }); if (i % 2 || i === batch.length - 1) for (const x of batch.slice(i - (i % 2), i + 1)) { const q = of('look', x.id); if (q) out.push({ kind: 'ask', q, s: x }); } });
  for (const m of ['hear', 'find']) for (const q of questions.filter((x) => x.mode === m)) out.push({ kind: 'ask', q, s: q.sign });
  for (const s of batch) out.push({ kind: 'draw', s });
  return out;
}

/** Урок целиком. Место в уроке сохраняется, ошибки возвращаются в конце. */
export default function Signs({ state = {}, save = () => {}, done, inSession }) {
  const { data, error } = useLoad('/signs/next'), [pos, setPos] = useState(state.pos || 0), [right, setRight] = useState(state.right || 0), [again, setAgain] = useState([]), { reload } = useApp();
  const pages = useMemo(() => (data ? lessonPages(data) : []), [data]);
  if (!data) return <Loading error={error} />;
  const all = [...pages, ...again], p = all[pos], asked = pages.filter((x) => x.kind === 'ask' || x.kind === 'draw').length;
  const finish = () => Promise.resolve(done({ learned: data.batch.map((s) => s.id), right, total: asked, pos })).then(reload);
  const step = (ok = true) => { const base = pos < pages.length, scored = p.kind === 'ask' || p.kind === 'draw', r = right + (base && scored && ok ? 1 : 0); if (!ok && (p.tries || 0) < 2) setAgain([...again, { ...p, tries: (p.tries || 0) + 1 }]); setRight(r); setPos(pos + 1); save({ pos: Math.min(pos + 1, pages.length), right: r }); scrollTo(0, 0); };
  if (!data.batch.length) return <section><h2>{signs.title}</h2><p>{tr('Все знаки этих уроков вы уже прошли. Они приходят в повторении.')}</p><Next go={() => done({ learned: [], right: 0, total: 0 })} text={inSession ? tr('Дальше') : tr('К списку')} /></section>;
  if (!p) return <section><h2>{tr('Новые знаки ваши')}</h2><p className="signrow">{data.batch.map((s) => <span key={s.id}><Sign c={s.c} size="xl" /><b className="py">{s.py}</b><small>{s.ru}</small></span>)}</p><p>{tr('Верно с первого раза: {n} из {all}.', { n: right, all: asked })} {signs.after}</p><Next go={finish} text={inSession ? tr('Дальше') : tr('К списку')} /></section>;
  return <section><h2>{signs.title}</h2><Bar value={pos / all.length} label={signs.title} />
    {p.kind === 'meet' ? <Meet key={pos} s={p.s} next={() => step()} /> : p.kind === 'ask' ? <SignQuestion key={pos} q={p.q} onDone={step} /> : <Draw key={pos} s={p.s} mode={p.kind} next={step} />}</section>;
}
const Next = ({ go, text }) => { const [busy, setBusy] = useState(false), f = async () => { if (busy) return; setBusy(true); try { await go(); } finally { setBusy(false); } }; useKeys({ Enter: f }); return <button className="main" disabled={busy} onClick={f}>{text}<Kbd>Enter</Kbd></button>; };
