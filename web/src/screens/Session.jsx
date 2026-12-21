// Занятие: ведёт по шагам и после каждого действия сохраняет место.
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { stop } from '../audio.js';
import { Kbd, Loading, Msg, plural, useApp, useKeys, useLoad } from '../ui.jsx';
import Review from '../steps/Review.jsx';
import Drill from '../steps/Drill.jsx';
import Intro from '../steps/Intro.jsx';
import { DayStep, STEP } from './Lesson.jsx';

export default function Session() {
  const [s, setS] = useState(null), [err, setErr] = useState(''), clock = useRef(Date.now()), { reload } = useApp();
  const begin = () => api('/session', { method: 'POST' }).then((x) => { setS(x); setErr(''); }, (e) => setErr(e.message));
  useEffect(() => { begin(); api('/voice/warm', { method: 'POST' }).catch(() => {}); return () => { stop(); reload(); }; }, []);
  // Время считаем только пока страница на виду
  useEffect(() => { const f = () => { if (!document.hidden) clock.current = Date.now(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  const spent = () => { const n = Math.min(600, (Date.now() - clock.current) / 1000); clock.current = Date.now(); return document.hidden ? 0 : n; };
  if (!s) return err ? <><Msg>{err}</Msg><button onClick={begin}>Попробовать снова</button></> : <Loading />;
  const step = s.steps[s.at], send = (body) => api(`/session/${s.id}`, { body: { step: step.id, seconds: spent(), ...body } });
  const save = (result) => send({ result }).then(() => setErr(''), (e) => setErr(`${e.message} Место не сохранено.`));
  const done = async (result) => { stop(); try { setS(await send({ result, done: true, at: s.at + 1 })); setErr(''); scrollTo(0, 0); } catch (e) { setErr(`${e.message} Нажмите «Дальше» ещё раз.`); } };
  const props = { state: s.results[step.id] || {}, save, done, inSession: true };
  return <>
    <nav className="rail" aria-label="Ход занятия">{s.steps.map((x, i) => <button key={x.id} className={i < s.at ? 'done' : i === s.at ? 'now' : ''} style={{ flexGrow: x.minutes }} disabled={i > s.at && !s.results[x.id]?.done} aria-current={i === s.at ? 'step' : undefined} onClick={() => send({ at: i }).then(setS, (e) => setErr(e.message))}><i /><span>{STEP[x.kind]}</span></button>)}<a className="quit" href="#/">Прервать</a></nav>
    {err && <Msg>{err}</Msg>}
    {step.kind === 'summary' ? <Summary s={s} /> : step.kind === 'review' ? <Review key={step.id} {...props} /> : step.kind === 'intro' ? <Intro key={step.id} {...props} /> : step.kind === 'drill' ? <Drill key={step.id} {...props} /> : <InDay key={step.id} step={step} props={props} />}
  </>;
}
function InDay({ step, props }) {
  const { data: day, error } = useLoad(`/day/${step.day}`), Step = DayStep[step.kind];
  return day ? <><p className="crumbs">{day.lessonTitle}. День {step.day.split('.')[1]}</p><Step day={day} {...props} /></> : <Loading error={error} />;
}

function Summary({ s }) {
  const { go } = useApp(), [r, setR] = useState(null), [err, setErr] = useState(''), sum = (k) => s.steps.filter((x) => x.kind === k).map((x) => s.results[x.id] || {})[0];
  const fin = () => api(`/session/${s.id}/finish`, { method: 'POST' }).then(setR, (e) => setErr(e.message)); useEffect(() => { fin(); }, []);
  useKeys({ Enter: () => r && go('/') });
  if (!r) return err ? <><Msg>{err}</Msg><button onClick={fin}>Попробовать снова</button></> : <Loading />;
  const p = r.progress, rows = [['Повторение', sum('review'), (x) => `вспомнили ${x.ok || 0} из ${(x.ok || 0) + (x.bad || 0)}`], ['Тоны', sum('drill'), (x) => `${x.right || 0} из ${x.total || 0}`], ['Упражнения', sum('exercises'), (x) => `${x.right || 0} из ${x.total || 0} с первого раза`], ['Вслух', sum('shadow'), (x) => `поняли ${x.good || 0} из ${x.total || 0} фраз`], ['Диктант', sum('listen'), (x) => `${x.right || 0} из ${x.total || 0}`]].filter(([, x]) => x?.done && (x.total ?? 1) > 0);
  return <section className="today"><h1>Занятие пройдено</h1><p className="lead">{plural(Math.max(1, Math.round(r.seconds / 60)), 'минута', 'минуты', 'минут')} занятий, {plural(p.game.streak.days, 'день', 'дня', 'дней')} подряд, +{p.game.today} опыта за сегодня.</p>
    <table className="wordlist"><tbody>{rows.map(([n, x, f]) => <tr key={n}><td>{n}</td><td>{f(x)}</td></tr>)}<tr><td>Слов в работе</td><td>{p.words.met}</td></tr><tr><td>Завтра повторить</td><td>{plural(p.ahead[1].n, 'карточку', 'карточки', 'карточек')}</td></tr></tbody></table>
    <button className="main start" onClick={() => go('/')}>Закончить<Kbd>Enter</Kbd></button></section>;
}
