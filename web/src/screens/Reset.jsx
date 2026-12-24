// Обнуление в три шага: выбрать, увидеть, что пропадёт, вписать точную фразу. Enter ничего не запускает.
import { tr, trx } from '../i18n.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Loading, Msg, plural, useApp, useLoad, mixed } from '../ui.jsx';

const same = (a, b) => { const n = (s) => s.trim().toLowerCase().replace(/,/g, '.').replace(/\s+/g, ' '); return n(a) === n(b); };
const list = (l) => [l.done && tr('отметки о прохождении: {n}', { n: plural(l.done, 'день', 'дня', 'дней') }), l.started && plural(l.started, 'начатый день', 'начатых дня', 'начатых дней'), l.words && tr('{n} из повторения', { n: plural(l.words, 'слово', 'слова', 'слов') }), l.points && plural(l.points, 'конструкция', 'конструкции', 'конструкций'), l.lines && tr('{n} для речи вслух', { n: plural(l.lines, 'фраза', 'фразы', 'фраз') }), l.signs && plural(l.signs, 'выученный знак', 'выученных знака', 'выученных знаков'), l.drills && plural(l.drills, 'тренировка тонов', 'тренировки тонов', 'тренировок тонов'), l.session && tr('незаконченное занятие'), l.xp && tr('опыт {n} и дни подряд', { n: l.xp })].filter(Boolean);

export default function Reset({ scope, id }) {
  const { data: course, error, reload } = useLoad('/course'), { go, reload: refresh } = useApp(), [done, setDone] = useState(null), [back, setBack] = useState(false), [err, setErr] = useState('');
  if (!course) return <Loading error={error} />;
  const ready = course.filter((l) => l.ready), to = (s, x) => go(`/reset/${s}${x ? `/${x}` : ''}`), lesson = scope === 'day' ? id?.split('.')[0] : scope === 'lesson' ? id : '';
  const undo = async () => { try { await api('/reset/undo', { body: { backup: done.backup } }); setBack(true); setErr(''); refresh(); reload(); } catch (e) { setErr(e.message); } };
  if (done) return <section><h1>{back ? tr('Всё вернулось') : tr('Обнулено')}</h1><p className="lead">{back ? tr('Прогресс снова такой, каким был до обнуления.') : tr('{what}: можно проходить заново.', { what: done.title })}</p>{err && <Msg>{err}</Msg>}
    <div className="row"><a className="btn" href="#/">{tr('На главную')}</a>{!back && <button onClick={undo}>{tr('Вернуть как было')}</button>}</div>{!back && <p className="soft">{tr('Вернуть можно, пока вы не начали заниматься дальше и не ушли с этого экрана.')}</p>}</section>;
  return <section><p className="crumbs"><a href="#/settings">{tr('Настройки')}</a></p><h1>{tr('Обнулить прогресс')}</h1>
    <div className="seg" role="group" aria-label={tr('Что обнулить')}>{[['day', tr('День')], ['lesson', tr('Урок')], ['course', tr('Весь курс')]].map(([s, t]) => <button key={s} aria-pressed={scope === s} onClick={() => to(s, s === 'course' ? '' : s === 'lesson' ? lesson || ready[0].n : `${lesson || ready[0].n}.1`)}>{t}</button>)}</div>
    {(scope === 'lesson' || scope === 'day') && <p><label>{tr('Какой:')} <select value={id || ''} onChange={(e) => to(scope, e.target.value)}>{scope === 'lesson' ? ready.map((l) => <option key={l.n} value={l.n}>{tr('Урок {n}', { n: l.n })}. {mixed(l.title)}</option>) : ready.flatMap((l) => l.days.map((d) => <option key={d.id} value={d.id}>{tr('День {n}', { n: d.id })}. {mixed(d.title)}{d.done ? ' ✓' : ''}</option>))}</select></label></p>}
    {scope && (scope === 'course' || id) && <Confirm key={`${scope}${id}`} scope={scope} id={id} done={(r) => { setDone(r); refresh(); }} />}</section>;
}

function Confirm({ scope, id, done }) {
  const { data: p, error } = useLoad(`/reset?scope=${scope}${id ? `&id=${encodeURIComponent(id)}` : ''}`), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { setText(''); }, [scope, id]);
  if (!p) return <Loading error={error} />; if (p.empty) return <p>{tr('Здесь пока нечего обнулять: прогресса нет.')}</p>;
  const ok = same(text, p.phrase), run = async () => { if (!ok || busy) return; setBusy(true); try { done(await api('/reset', { body: { scope, id, phrase: text } })); } catch (e) { setErr(e.message); setBusy(false); } };
  return <div className="danger"><h2>{mixed(p.title)}</h2><p>{tr('Пропадёт:')}</p><ul>{list(p.lost).map((x) => <li key={x}>{x}</li>)}</ul>
    <p className="soft">{scope === 'course' ? tr('Настройки, уроки и записи голоса останутся.') : tr('Остальные дни, дни подряд и настройки останутся. Опыт за эти шаги обнулится, его можно заработать снова.')}</p>
    <p><label>{trx('Чтобы подтвердить, впишите: {p}', { p: <b>{p.phrase}</b> })}<br /><input className="typed" value={text} onChange={(e) => { setText(e.target.value); setErr(''); }} autoComplete="off" spellCheck="false" /></label></p>
    {err && <Msg>{err}</Msg>}<div className="row"><button className="wipe" disabled={!ok || busy} onClick={run}>{busy ? tr('Обнуляю…') : tr('Обнулить')}</button><a href="#/settings">{tr('Не обнулять')}</a></div></div>;
}
