// Все знаки курса: какие уже знакомы, какие следующие. Отсюда же можно начать урок вне занятия.
import { tr } from '../i18n.jsx';
import { useEffect, useRef, useState } from 'react';
import { signs } from '@pack/web.jsx';
import { Strokes } from '@pack/strokes.jsx';
import { api } from '../api.js';
import { play } from '../audio.js';
import { Bar, Kbd, Loading, Msg, Speaker, useApp, useKeys, useLoad } from '../ui.jsx';
import Lesson, { Sign, SignFacts } from '../steps/Signs.jsx';

export default function Signs({ part }) {
  const { go, state } = useApp(), [err, setErr] = useState(''), [key] = useState(`signs-${state.signs?.known.length}`), [kept] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key)) || {}; } catch { return {}; } });
  // Место в уроке переживает обновление страницы; ключ меняется, когда знаки выучены
  const save = (x) => { try { sessionStorage.setItem(key, JSON.stringify(x)); } catch { /* без сохранения тоже можно */ } };
  if (part === 'learn') return <>{err && <Msg>{err}</Msg>}<Lesson state={kept} save={save} done={async (r) => { try { if (r.learned.length) await api('/signs/learned', { body: r }); go('/signs'); } catch (e) { setErr(e.message); } }} /></>;
  return <All />;
}
function All() {
  const { data, error } = useLoad('/signs'), { go } = useApp(), [open, setOpen] = useState(null), learn = () => go('/signs/learn');
  useKeys({ Enter: () => data && !open && data.some((s) => s.box == null) && learn() });
  if (!data) return <Loading error={error} />;
  const known = data.filter((s) => s.box != null).length, sets = Map.groupBy(data, (s) => s.set), next = data.find((s) => s.box == null)?.set;
  return <section><h1>{signs.title}</h1><p className="lead">{signs.lead}</p>
    <Bar value={known / data.length} label={signs.title} /><p className="soft">{tr('Знакомы: {n} из {all}', { n: known, all: data.length })}</p>
    {next && <button className="main start" onClick={learn}>{known ? tr('Следующие пять') : tr('Начать с первых пяти')}<Kbd>Enter</Kbd></button>}
    <ol className="signsets">{[...sets].map(([n, list]) => <li key={n} className={n === next ? 'now' : ''}><span className="n">{n}</span>{list.map((s) => <button key={s.id} className={s.box == null ? 'new' : s.box >= 3 ? 'firm' : 'met'} onClick={() => setOpen(s)} aria-label={`${s.py}, ${s.ru}`}><Sign c={s.c} size="l" /><small className="py">{s.py}</small></button>)}</li>)}</ol>
    {open && <SignSheet s={open} close={() => setOpen(null)} />}</section>;
}
function SignSheet({ s, close }) {
  const ref = useRef(null), [n, setN] = useState(0), say = () => play(s.audio);
  useEffect(() => { const back = document.activeElement; ref.current?.focus(); say(); return () => back?.focus?.(); }, []);
  useKeys({ modal: true, Escape: close, Space: say, KeyR: () => setN((x) => x + 1) });
  return <div className="veil" onClick={close}><div className="sheet" role="dialog" aria-modal="true" aria-label={`${s.py}, ${s.ru}`} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}><button className="x" onClick={close} aria-label={tr('Закрыть')}>×</button>
    <Strokes c={s.c} size={200} again={n} /><p><button className="link" onClick={() => setN(n + 1)}>{tr('Показать ещё раз')}</button><Kbd>R</Kbd></p><p className="signname"><b className="py">{s.py}</b><Speaker audio={s.audio} big rate={1} /></p><p className="mean">{s.ru}</p><SignFacts s={s} /></div></div>;
}
