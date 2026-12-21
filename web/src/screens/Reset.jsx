// Обнуление в три шага: выбрать, увидеть, что пропадёт, вписать точную фразу. Enter ничего не запускает.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Loading, Msg, plural, useApp, useLoad } from '../ui.jsx';

const same = (a, b) => { const n = (s) => s.trim().toLowerCase().replace(/,/g, '.').replace(/\s+/g, ' '); return n(a) === n(b); };
const list = (l) => [l.done && `отметки о ${plural(l.done, 'пройденном дне', 'пройденных днях', 'пройденных днях')}`, l.started && plural(l.started, 'начатый день', 'начатых дня', 'начатых дней'), l.words && `${plural(l.words, 'слово', 'слова', 'слов')} из повторения`, l.points && plural(l.points, 'конструкция', 'конструкции', 'конструкций'), l.lines && `${plural(l.lines, 'фраза', 'фразы', 'фраз')} для речи вслух`, l.drills && plural(l.drills, 'тренировка тонов', 'тренировки тонов', 'тренировок тонов'), l.session && 'незаконченное занятие', l.xp && `${l.xp} опыта и дни подряд`].filter(Boolean);

export default function Reset({ scope, id }) {
  const { data: course, error, reload } = useLoad('/course'), { go, reload: refresh } = useApp(), [done, setDone] = useState(null), [back, setBack] = useState(false), [err, setErr] = useState('');
  if (!course) return <Loading error={error} />;
  const ready = course.filter((l) => l.ready), to = (s, x) => go(`/reset/${s}${x ? `/${x}` : ''}`), lesson = scope === 'day' ? id?.split('.')[0] : scope === 'lesson' ? id : '';
  const undo = async () => { try { await api('/reset/undo', { body: { backup: done.backup } }); setBack(true); setErr(''); refresh(); reload(); } catch (e) { setErr(e.message); } };
  if (done) return <section><h1>{back ? 'Всё вернулось' : 'Обнулено'}</h1><p className="lead">{back ? 'Прогресс снова такой, каким был до обнуления.' : `${done.title}: можно проходить заново.`}</p>{err && <Msg>{err}</Msg>}
    <div className="row"><a className="btn" href="#/">На главную</a>{!back && <button onClick={undo}>Вернуть как было</button>}</div>{!back && <p className="soft">Вернуть можно, пока вы не начали заниматься дальше и не ушли с этого экрана.</p>}</section>;
  return <section><p className="crumbs"><a href="#/settings">Настройки</a></p><h1>Обнулить прогресс</h1>
    <div className="seg" role="group" aria-label="Что обнулить">{[['day', 'День'], ['lesson', 'Урок'], ['course', 'Весь курс']].map(([s, t]) => <button key={s} aria-pressed={scope === s} onClick={() => to(s, s === 'course' ? '' : s === 'lesson' ? lesson || ready[0].n : `${lesson || ready[0].n}.1`)}>{t}</button>)}</div>
    {(scope === 'lesson' || scope === 'day') && <p><label>Какой: <select value={id || ''} onChange={(e) => to(scope, e.target.value)}>{scope === 'lesson' ? ready.map((l) => <option key={l.n} value={l.n}>Урок {l.n}. {l.title}</option>) : ready.flatMap((l) => l.days.map((d) => <option key={d.id} value={d.id}>День {d.id}. {d.title}{d.done ? ' ✓' : ''}</option>))}</select></label></p>}
    {scope && (scope === 'course' || id) && <Confirm key={`${scope}${id}`} scope={scope} id={id} done={(r) => { setDone(r); refresh(); }} />}</section>;
}

function Confirm({ scope, id, done }) {
  const { data: p, error } = useLoad(`/reset?scope=${scope}${id ? `&id=${encodeURIComponent(id)}` : ''}`), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { setText(''); }, [scope, id]);
  if (!p) return <Loading error={error} />; if (p.empty) return <p>Здесь пока нечего обнулять: прогресса нет.</p>;
  const ok = same(text, p.phrase), run = async () => { if (!ok || busy) return; setBusy(true); try { done(await api('/reset', { body: { scope, id, phrase: text } })); } catch (e) { setErr(e.message); setBusy(false); } };
  return <div className="danger"><h2>{p.title}</h2><p>Пропадёт:</p><ul>{list(p.lost).map((x) => <li key={x}>{x}</li>)}</ul>
    <p className="soft">{scope === 'course' ? 'Настройки, уроки и записи голоса останутся.' : 'Остальные дни, дни подряд и настройки останутся. Опыт за эти шаги обнулится, его можно заработать снова.'}</p>
    <p><label>Чтобы подтвердить, впишите: <b>{p.phrase}</b><br /><input className="typed" value={text} onChange={(e) => { setText(e.target.value); setErr(''); }} autoComplete="off" spellCheck="false" /></label></p>
    {err && <Msg>{err}</Msg>}<div className="row"><button className="wipe" disabled={!ok || busy} onClick={run}>{busy ? 'Обнуляю…' : 'Обнулить'}</button><a href="#/settings">Не обнулять</a></div></div>;
}
