import { tr } from '../i18n.jsx';
import { useEffect, useRef, useState } from 'react';
import { typing } from '@pack/web.jsx';
import { api } from '../api.js';
import { Bar, Kbd, Msg, Phrase, Speaker, Toggles, useApp, useKeys, mixed } from '../ui.jsx';
import { play } from '../audio.js';
import { Lines, Pulse, useScene } from './Dialogue.jsx';

/** Сцена без текста → диктант (смысл, запись, набор) → текст. */
export default function Listen({ day, state, save, done }) {
  const [s, set] = useState({ phase: state.phase || 'scene', pos: state.pos || 0, right: state.right || 0 }), sc = useScene(day), [list] = useState(day.dictation), [cur, setCur] = useState(0);
  const upd = (p) => { const n = { ...s, ...p }; set(n); save(n); scrollTo(0, 0); }, end = () => done({ ...s, total: list.length });
  const after = () => upd(list.length ? { phase: 'dict' } : { phase: 'text' });
  useKeys(s.phase === 'scene' ? { KeyA: () => sc.all(), Space: () => sc.all(), Enter: after } : s.phase === 'text' ? { KeyA: () => sc.all(), Enter: end } : {});
  if (s.phase === 'scene') return <section><h2>{tr('Слушаем')}</h2><p>{tr('Та же сцена, но без текста. Теперь вы знаете слова: проверьте, сколько слышно.')}</p><div className="row"><button className="main" onClick={() => sc.all()}>{sc.playing ? tr('Остановить') : tr('Слушать сцену')}<Kbd>A</Kbd></button><button onClick={after}>{tr('К диктанту')}<Kbd>Enter</Kbd></button></div><Pulse day={day} now={sc.now} /></section>;
  if (s.phase === 'dict') { const q = list[Math.min(s.pos, list.length - 1)]; return <section><h2>{tr('Диктант')}</h2><Bar value={s.pos / list.length} label={tr('Диктант')} /><p className="soft">{tr('{n} из {all}', { n: s.pos + 1, all: list.length })}</p><Dictation key={q.id} q={q} onDone={(ok) => upd({ right: s.right + (ok ? 1 : 0), pos: s.pos + 1, ...(s.pos + 1 < list.length ? {} : { phase: 'text' }) })} /></section>; }
  return <section><h2>{tr('Теперь с текстом')}</h2><p>{tr('В диктанте верно: {n} из {all}. Послушайте ещё раз, следя за строками.', { n: s.right, all: list.length })}</p><div className="stickybar"><button onClick={() => sc.all()}>{sc.playing ? tr('Остановить') : tr('Вся сцена')}<Kbd>A</Kbd></button><Toggles /></div><Lines day={day} now={sc.now} cur={cur} setCur={setCur} /><button className="main next" onClick={end}>{tr('Дальше')}<Kbd>Enter</Kbd></button></section>;
}

export function Dictation({ q, onDone }) {
  const { settings } = useApp(), [res, setRes] = useState(null), [text, setText] = useState(''), [warn, setWarn] = useState(''), input = useRef(null), again = () => play(q.audio, { rate: settings.speed });
  useEffect(() => { again(); if (q.mode === 'type') input.current?.focus(); }, [q]);
  const pick = (o) => o && !res && setRes({ ok: o.id === q.id, chosen: o.id });
  const check = async () => { if (res) return; if (!text.trim()) { setWarn(tr('Пусто. Напишите, что услышали, хотя бы один слог, или нажмите «Не расслышал».')); again(); return; } try { const r = await api('/typed', { body: { ref: q.id, text } }); setWarn(''); setRes(r); input.current?.blur(); } catch (e) { setWarn(e.message); } };
  useKeys({ typing: ['Enter', 'ArrowUp'], Space: again, ArrowUp: again, Enter: () => (res ? onDone(res.ok) : q.mode === 'type' && check()), ...(q.mode === 'type' ? {} : Object.fromEntries(q.options.map((o, i) => [`Digit${i + 1}`, () => pick(o)]))) });
  return <div className="exercise"><div className="say"><Speaker audio={q.audio} big kbd={q.mode === 'type' ? '↑' : tr('пробел')} label={tr('Послушать ещё раз')} /><span>{q.mode === 'meaning' ? tr('Что это значит?') : q.mode === 'script' ? tr('Какую фразу вы услышали?') : typing.label}</span></div>
    {q.mode === 'type' ? <><input ref={input} className="typed" value={text} disabled={!!res} onChange={(e) => { setText(e.target.value); setWarn(''); }} placeholder={typing.placeholder} aria-label={typing.label} autoComplete="off" autoCapitalize="off" spellCheck="false" /><p className="soft">{typing.hint}</p>{!res && <div className="row"><button className="main" onClick={check}>{tr('Проверить')}<Kbd>Enter</Kbd></button><button onClick={() => setRes({ ok: false, parts: [] })}>{tr('Не расслышал')}</button></div>}</>
      : <div className="options">{q.options.map((o, i) => <button key={o.id} disabled={!!res} className={res ? (o.id === q.id ? 'right' : res.chosen === o.id ? 'wrong' : '') : ''} onClick={() => pick(o)}><Kbd>{i + 1}</Kbd>{q.mode === 'meaning' ? <span>{mixed(o.ru)}</span> : <Phrase x={o} plain show={{ script: true }} />}</button>)}</div>}
    {warn && <Msg kind="warn">{warn}</Msg>}
    <div className="verdict" aria-live="polite">{res && <><p className={res.ok ? 'good' : 'bad'}><b>{res.ok ? tr('Верно.') : tr('Не совсем.')}</b>{res.unreadable && ` ${tr('Такого написания не бывает: проверьте буквы.')}`}{res.ok && res.tones != null && res.tones < res.parts.length && ` ${tr('Верных тонов: {n} из {all}.', { n: res.tones, all: res.parts.length })}`}</p>
      {res.parts?.length > 0 && <p className="parts">{res.parts.map((p, i) => <span key={i} className={`py ${p.ok ? 'good' : 'bad'}`}>{p.want}{!p.ok && <small>{p.got || tr('пропущен')}</small>}</span>)}</p>}
      <p><Phrase x={q.line} show={{ script: true, reading: true }} /></p><p className="soft">{mixed(q.line.ru)}</p><button className="main" onClick={() => onDone(res.ok)}>{tr('Дальше')}<Kbd>Enter</Kbd></button></>}</div></div>;
}
