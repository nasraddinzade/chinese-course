import { tr } from '../i18n.jsx';
import { useEffect, useState } from 'react';
import { Bar, Kbd, Phrase, Speaker, useApp, useKeys } from '../ui.jsx';
import { soundNote } from '@pack/web.jsx';
import { play } from '../audio.js';

export default function Words({ day, state, save, done, inSession }) {
  const { settings } = useApp(), [i, setI] = useState(Math.min(state.pos || 0, day.words.length - 1)), [all, setAll] = useState(!inSession && !!day.progress.steps.words), w = day.words[i];
  const go = (n) => { if (n >= day.words.length) return done(); if (n < 0) return; setI(n); save({ pos: n }); };
  useEffect(() => { if (!all) play(w.audio); }, [i, all]);
  useKeys({ Space: () => play(w.audio), KeyE: () => play(w.example.audio, { rate: settings.speed }), Enter: () => (all ? done() : go(i + 1)), ArrowRight: () => go(i + 1), ArrowLeft: () => go(i - 1) });
  if (all) return <section><h2>{tr('Слова дня')}</h2><table className="wordlist"><tbody>{day.words.map((x) => <tr key={x.id}><td><Speaker audio={x.audio} label={x.w} /></td><td><Phrase x={x} show={{ script: true, reading: true }} /></td><td>{x.ru}</td><td className="soft">{x.level}</td></tr>)}</tbody></table><div className="row"><button onClick={() => setAll(false)}>{tr('По одному')}</button><button className="main" onClick={() => done()}>{tr('Дальше')}<Kbd>Enter</Kbd></button></div></section>;
  return <section><h2>{tr('Слова дня')}</h2><Bar value={(i + 1) / day.words.length} label={tr('Слова')} /><div className="wordcard">
    <div className="wordhead"><Phrase x={w} size="xl" plain show={{ script: true, reading: true }} /><Speaker audio={w.audio} big rate={1} kbd={tr('пробел')} label={tr('Прослушать слово')} /></div>
    <p className="mean">{w.ru}</p>{soundNote(w.tokens) && <p className="soft">{soundNote(w.tokens)}</p>}<p className="tags"><span>{w.pos}</span><span>{w.level}</span></p>
    <div className="ex"><div className="row"><Phrase x={w.example} show={{ script: true, reading: true }} /><Speaker audio={w.example.audio} kbd="E" label={tr('Прослушать пример')} /></div><p className="soft">{w.example.ru}</p></div></div>
    <div className="row between"><button disabled={!i} onClick={() => go(i - 1)}>{tr('Назад')}<Kbd>←</Kbd></button><span className="soft">{tr('{n} из {all}', { n: i + 1, all: day.words.length })}</span><button className="main" onClick={() => go(i + 1)}>{i + 1 < day.words.length ? tr('Следующее') : tr('Дальше')}<Kbd>Enter</Kbd></button></div>
    <p className="soft">{tr('Скажите каждое слово вслух. Заучивать не нужно: слова сами придут в повторение завтра.')}</p></section>;
}
