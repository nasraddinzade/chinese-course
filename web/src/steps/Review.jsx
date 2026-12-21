import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Bar, Kbd, Loading, Msg, Phrase, Speaker, plural, useApp, useKeys, useLoad } from '../ui.jsx';
import { Exercise } from '../Exercise.jsx';
import { DrillCard } from './Drill.jsx';
import { play } from '../audio.js';

const ASK = { word: { read: 'Что это значит?', hear: 'Что вы услышали?', say: 'Как это по-китайски?' }, line: { hear: 'О чём фраза?', say: 'Скажите это по-китайски' } };
/** Каждый ответ сразу записан на сервере, поэтому после обрыва очередь просто продолжается. */
export default function Review({ state, save, done, inSession }) {
  const { data, error } = useLoad('/review'), [q, setQ] = useState(null), [n, setN] = useState({ ok: state.ok || 0, bad: state.bad || 0 }), [err, setErr] = useState('');
  useEffect(() => { if (data) setQ(data.cards); }, [data]);
  if (!q) return <section><h2>Повторение</h2><Loading error={error} /></section>;
  const c = q[0], total = n.ok + n.bad + q.length;
  const answer = async (ok) => {
    if (!c.retry) try { await api('/answer', { body: { kind: c.kind, ref: c.ref, ok, data: { mode: c.mode } } }); setErr(''); } catch (e) { setErr(`${e.message} Ответ не записан.`); return; }
    const m = c.retry ? n : { ok: n.ok + (ok ? 1 : 0), bad: n.bad + (ok ? 0 : 1) }; setN(m); save(m); setQ([...q.slice(1), ...(ok || c.retry >= 2 ? [] : [{ ...c, retry: (c.retry || 0) + 1 }])]);
  };
  if (!c) return <section><h2>Повторение</h2>{n.ok + n.bad ? <p>Готово: вспомнили {n.ok} из {n.ok + n.bad}. {n.bad > 0 && 'Остальное вернётся завтра.'}</p> : <p>На сегодня повторять нечего.</p>}{data.moved > 0 && <p className="soft">За пропуск накопилось ещё {plural(data.moved, 'карточка', 'карточки', 'карточек')}. Они разложены по ближайшим дням, чтобы не навалилось сразу.</p>}<DoneButton done={() => done(n)} inSession={inSession} /></section>;
  return <section><h2>Повторение</h2><Bar value={(n.ok + n.bad) / total} label="Повторение" /><p className="soft">Осталось {q.length}{c.retry ? '. Ещё раз то, что забылось' : ''}</p>{err && <Msg>{err}</Msg>}<Card key={`${c.kind}${c.ref}${c.retry || 0}`} c={c} answer={answer} /></section>;
}
const DoneButton = ({ done, inSession }) => { useKeys({ Enter: done }); return <button className="main" onClick={done}>{inSession ? 'Дальше' : 'На главную'}<Kbd>Enter</Kbd></button>; };

function Card({ c, answer }) {
  if (c.kind === 'point') return <><p className="soft">{c.point.title}</p><Exercise e={c.question} onDone={answer} /></>;
  if (c.kind === 'drill') return <DrillCard c={c.drill} onDone={answer} />;
  return <Flip c={c} answer={answer} />;
}
function Flip({ c, answer }) {
  const { settings } = useApp(), [open, setOpen] = useState(false), [hint, setHint] = useState(false), x = c.word || c.line, rate = c.line ? settings.speed : 1, say = () => play(x.audio, { rate });
  useEffect(() => { if (c.mode === 'hear') say(); }, []);
  const show = () => { setOpen(true); if (c.mode !== 'hear') say(); };
  useKeys(open ? { Space: say, Digit1: () => answer(false), Digit2: () => answer(true), Enter: () => answer(true) } : { Space: show, Enter: show, ArrowUp: say, KeyP: () => setHint(!hint) });
  return <div className="flash"><p className="prompt">{ASK[c.kind][c.mode]}</p>
    {!open && c.mode === 'read' && <Phrase x={x} size="xl" plain show={{ script: true, reading: hint, colors: false }} />}{!open && c.mode === 'read' && <p><button className="link" onClick={() => setHint(!hint)}>{hint ? 'Спрятать чтение' : 'Подсказать чтение'}</button><Kbd>P</Kbd></p>}{!open && c.mode === 'hear' && <Speaker audio={x.audio} big rate={rate} kbd="↑" label="Послушать ещё раз" />}{!open && c.mode === 'say' && <p className="big">{x.ru}</p>}
    {!open ? <button className="main" onClick={show}>Показать<Kbd>пробел</Kbd></button> : <><div className="wordhead"><Phrase x={x} size={c.word ? 'xl' : 'l'} plain show={{ script: true, reading: true }} /><Speaker audio={x.audio} big rate={rate} kbd="пробел" /></div><p className="mean">{x.ru}</p>
      {c.word?.example && <div className="ex"><Phrase x={c.word.example} size="s" plain show={{ script: true, reading: true }} /><Speaker audio={c.word.example.audio} /><p className="soft">{c.word.example.ru}</p></div>}
      <div className="row grade"><button onClick={() => answer(false)}>Не вспомнил<Kbd>1</Kbd></button><button className="main" onClick={() => answer(true)}>Помню<Kbd>2</Kbd></button></div></>}</div>;
}
