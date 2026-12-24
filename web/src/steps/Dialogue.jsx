import { tr } from '../i18n.jsx';
import { useEffect, useRef, useState } from 'react';
import { AddButton, Kbd, Msg, Phrase, Speaker, Toggles, useApp, useKeys, mixed } from '../ui.jsx';
import { play, playAll, stop } from '../audio.js';
import { PointBody } from './Grammar.jsx';
import { NoteBody } from './Note.jsx';

/** Сцена с проигрыванием по репликам. */
export function useScene(day) {
  const { settings } = useApp(), [now, setNow] = useState(-1), busy = useRef(false), keys = day.dialogue.map((l) => l.audio);
  const all = async (from = 0) => { if (busy.current) { stop(); return 'stopped'; } busy.current = true; const r = await playAll(keys, { rate: settings.speed, from, onLine: setNow }); busy.current = false; return r; };
  useEffect(() => () => stop(), []);
  return { now, all, playing: now >= 0 };
}
/** Сцена без текста: полоски вместо реплик, своя сторона у каждого. */
export const Pulse = ({ day, now }) => <div className="pulse" aria-hidden="true">{day.dialogue.map((l, i) => <i key={l.id} className={`${l.hero ? 'hero' : ''} ${now === i ? 'now' : ''}`} style={{ width: `${12 + l.text.length * 3}%` }} />)}</div>;

export function Lines({ day, now, cur, setCur, onPoint, onNote }) {
  const { settings } = useApp(), box = useRef(null);
  useEffect(() => { if (now >= 0) box.current?.children[now]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [now]);
  return <ol className="lines" ref={box}>{day.dialogue.map((l, i) => {
    const pts = day.grammar.flatMap((g) => g.lines.filter((x) => x.n === i).map((x) => ({ g, part: x.part }))), named = [...new Map(pts.map((p) => [p.g.id, p.g])).values()];
    return <li key={l.id} className={`${l.hero ? 'hero' : ''} ${now === i ? 'now' : ''} ${cur === i ? 'cur' : ''}`} onClick={() => setCur?.(i)}>
      <span className="who">{mixed(l.who)}</span><div className="line"><div className="row nowrap"><Speaker audio={l.audio} label={tr('Реплика {n}', { n: i + 1 })} /><Phrase x={l} marks={onPoint ? pts.map((p) => p.part) : []} /></div>
        {settings.show.translation && <p className="ru">{mixed(l.ru)}</p>}
        {onPoint && (named.length > 0 || (onNote && l.note)) && <p className="points">{onNote && l.note && <button className="whybtn" onClick={(e) => { e.stopPropagation(); onNote(l); }}>{tr('Почему так?')}</button>}{named.map((g) => <button key={g.id} onClick={(e) => { e.stopPropagation(); onPoint(g); }}>{mixed(g.title)}</button>)}</p>}</div></li>;
  })}</ol>;
}

export function PointSheet({ g, close }) {
  useKeys({ modal: true, Escape: close });
  const ref = useRef(null); useEffect(() => { ref.current?.focus(); }, []);
  return <div className="veil" onClick={close}><div className="sheet wide" role="dialog" aria-modal="true" aria-label={g.title} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}><button className="x" onClick={close} aria-label={tr('Закрыть')}>×</button><PointBody g={g} quiz /><AddButton kind="point" id={g.id} /></div></div>;
}

export function NoteSheet({ line, close }) {
  useKeys({ modal: true, Escape: close });
  const ref = useRef(null); useEffect(() => { ref.current?.focus(); }, []);
  return <div className="veil" onClick={close}><div className="sheet wide" role="dialog" aria-modal="true" aria-label={tr('Почему так?')} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}><button className="x" onClick={close} aria-label={tr('Закрыть')}>×</button><h3>{tr('Почему так?')}</h3><NoteBody line={line} /></div></div>;
}

export default function Dialogue({ day, state, save, done }) {
  const s = useScene(day), [open, setOpen] = useState(!!state.open), [heard, setHeard] = useState(false), [cur, setCur] = useState(0), [point, setPoint] = useState(null), [note, setNote] = useState(null), silent = day.dialogue.filter((l) => !l.audio).length;
  const reveal = () => { setOpen(true); save({ open: true }); }, listen = async () => { if ((await s.all()) === 'ended') setHeard(true); };
  const move = (d) => { const i = Math.max(0, Math.min(day.dialogue.length - 1, cur + d)); setCur(i); play(day.dialogue[i].audio); };
  useKeys({ Space: () => (open ? play(day.dialogue[cur].audio) : listen()), KeyA: listen, Enter: () => (open ? done() : reveal()), ...(open ? { ArrowDown: () => move(1), ArrowRight: () => move(1), ArrowUp: () => move(-1), ArrowLeft: () => move(-1) } : {}) });
  return <section>
    <h2>{mixed(day.title)}</h2><p className="lead">{mixed(day.scene)}</p>
    {silent > 0 && <Msg kind="warn">{tr('Звука нет у реплик: {n} из {all}. Озвучьте урок: npm run voice.', { n: silent, all: day.dialogue.length })}</Msg>}
    {!open ? <div className="first"><p>{tr('Сначала просто послушайте. Ничего не понять с первого раза нормально: ловите голоса, настроение и знакомые слова.')}</p>
      <div className="row"><button className="main" onClick={listen}>{s.playing ? tr('Остановить') : heard ? tr('Послушать ещё раз') : tr('Послушать сцену')}<Kbd>A</Kbd></button><button onClick={reveal}>{tr('Показать текст')}<Kbd>Enter</Kbd></button></div>
      <Pulse day={day} now={s.now} /></div>
      : <><div className="stickybar"><button onClick={listen}>{s.playing ? tr('Остановить') : tr('Вся сцена')}<Kbd>A</Kbd></button><Toggles /></div>
        <Lines day={day} now={s.now} cur={cur} setCur={setCur} onPoint={setPoint} onNote={setNote} />
        <p className="soft">{tr('Нажмите на слово, чтобы увидеть значение. Подчёркнутое разбирается в грамматике.')}</p>
        <button className="main next" onClick={() => done()}>{tr('Дальше')}<Kbd>Enter</Kbd></button></>}
    {note && <NoteSheet line={note} close={() => setNote(null)} />}
    {point && <PointSheet g={point} close={() => setPoint(null)} />}
  </section>;
}
