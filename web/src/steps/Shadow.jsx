import { tr } from '../i18n.jsx';
import { useEffect, useState } from 'react';
import { Bar, Kbd, Phrase, Toggles, useApp, useKeys, mixed } from '../ui.jsx';
import { Recorder } from '../Recorder.jsx';
import { play } from '../audio.js';

const TRIES = 3;
/** Повтор за диктором. Режим «сначала на слух»: послушал, сказал, потом сверил. Больше трёх попыток на фразу не просим. */
export default function Shadow({ day, state, save, done }) {
  const { settings } = useApp(), list = day.shadow.map((id) => day.dialogue.find((l) => l.id === id)), [s, set] = useState({ pos: Math.max(0, Math.min(state.pos || 0, list.length - 1)), blind: !!state.blind, good: state.good || 0 });
  const [tries, setTries] = useState(0), [ok, setOk] = useState(false), [noMic, setNoMic] = useState(false), [recording, setRecording] = useState(false), [peek, setPeek] = useState(false), l = list[s.pos], hide = s.blind && !tries && !peek;
  useEffect(() => { setTries(0); setOk(false); setPeek(false); if (l) play(l.audio, { rate: settings.speed }); }, [s.pos]);
  const upd = (p) => { const n = { ...s, ...p }; set(n); save(n); };
  const next = () => { if (recording) return; const good = s.good + (ok ? 1 : 0); if (s.pos + 1 >= list.length) return done({ ...s, good, total: list.length }); upd({ pos: s.pos + 1, good }); scrollTo(0, 0); };
  const again = () => !recording && l && play(l.audio, { rate: settings.speed });
  useKeys({ Space: again, Enter: () => (l ? next() : done()), ArrowRight: next, KeyB: () => upd({ blind: !s.blind }) });
  if (!l) return <section><h2>{tr('Повторяем вслух')}</h2><p>{tr('Озвученных фраз в этом дне нет.')}</p><button className="main" onClick={() => done()}>{tr('Дальше')}</button></section>;
  const result = (r) => { if (r.mic) return setNoMic(true); if (r.error) return; setNoMic(false); setTries((n) => n + 1); if (r.accept) setOk(true); };
  return <section><h2>{tr('Повторяем вслух')}</h2><Bar value={(s.pos + 1) / list.length} label={tr('Фразы')} />
    <div className="row between"><div className="seg" role="group" aria-label={tr('Режим')}><button aria-pressed={!s.blind} onClick={() => upd({ blind: false })}>{tr('С текстом')}</button><button aria-pressed={s.blind} onClick={() => upd({ blind: true })}>{tr('Сначала на слух')}<Kbd>B</Kbd></button></div><Toggles only={['reading', 'colors']} /></div>
    <div className="shadowline"><p className="soft">{tr('{n} из {all}', { n: s.pos + 1, all: list.length })}. {mixed(l.who)}</p>{hide ? <><p className="hiddenline">{tr('Послушайте и повторите не глядя')}</p><button onClick={() => setPeek(true)}>{tr('Подсмотреть текст')}</button></> : <><Phrase x={l} size="l" show={{ script: true }} /><p className="soft">{mixed(l.ru)}</p></>}</div>
    <div className="row"><button onClick={again} disabled={recording}>{tr('Послушать')}<Kbd>{tr('пробел')}</Kbd></button></div>
    <Recorder audio={l.audio} rate={settings.speed} onResult={result} onState={(x) => setRecording(x !== 'idle')} />
    {noMic && <p>{tr('Можно продолжать и без записи: повторяйте вслух за диктором и сравнивайте на слух.')}</p>}
    {tries >= TRIES && !ok && <p>{tr('Трёх попыток хватит. Эта фраза ещё вернётся в повторении, идём дальше.')}</p>}
    <button className={ok || noMic || tries >= TRIES ? 'main next' : 'next'} disabled={recording} onClick={next}>{ok || noMic || tries ? tr('Дальше') : tr('Пропустить')}<Kbd>Enter</Kbd></button></section>;
}
