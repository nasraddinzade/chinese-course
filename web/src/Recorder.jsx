// Записать фразу и получить разбор. Отказ микрофона не останавливает занятие.
import { tr } from './i18n.jsx';
import { useEffect, useRef, useState } from 'react';
import { VoiceFeedback } from '@pack/web.jsx';
import { api } from './api.js';
import { FAKE, play, record, stop } from './audio.js';
import { Kbd, Msg, useKeys } from './ui.jsx';

export function Recorder({ audio, rate = 1, onResult, onState }) {
  const [st, setSt] = useState('idle'), [r, setR] = useState(null), [err, setErr] = useState(''), rec = useRef(null), level = useRef(null), timers = useRef([]), alive = useRef(true);
  const to = (s) => { setSt(s); onState?.(s); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; timers.current.forEach(clearTimeout); rec.current?.stop(); rec.current = null; }; }, []);
  useEffect(() => { setR(null); setErr(''); setSt('idle'); }, [audio]);
  async function start() {
    if (st !== 'idle' || rec.current) return; stop(); setErr(''); setR(null); to('wait');
    try { rec.current = await record({ refKey: audio, onLevel: (v) => { if (level.current) level.current.style.transform = `scaleX(${Math.min(1, v * 14)})`; } }); } catch (e) { to('idle'); setErr(e.message); onResult?.({ error: e.message, mic: true }); return; }
    if (!alive.current) { rec.current.stop(); rec.current = null; return; }
    // Микрофон первые полсекунды гудит, поэтому «Говорите» появляется чуть позже включения.
    timers.current = [setTimeout(() => rec.current && to('rec'), FAKE ? 0 : 700), setTimeout(() => rec.current && finish(), 15000)];
    rec.current.ended?.then(() => rec.current && finish());
  }
  async function finish() {
    const wav = rec.current?.stop(); rec.current = null; timers.current.forEach(clearTimeout); if (!wav) return; to('busy');
    let res; try { res = await api(`/voice/${audio}${FAKE ? '?test=1' : ''}`, { raw: wav }); } catch (e) { res = { error: e.message }; }
    if (!alive.current) return; to('idle'); if (res.error) setErr(res.error); else setR(res); onResult?.(res);
  }
  const toggle = () => (rec.current ? finish() : start()), on = st === 'rec' || st === 'wait';
  useKeys({ KeyR: toggle, KeyM: () => r?.file && play(null, { url: `/voice/${r.file}` }) });
  return <div className="recorder">
    <div className="row"><button className={on ? 'recbtn on' : 'recbtn'} disabled={st === 'busy'} onClick={toggle}><i aria-hidden="true" />{st === 'busy' ? tr('Слушаю запись…') : st === 'wait' ? tr('Включаю микрофон…') : st === 'rec' ? tr('Готово') : r || err ? tr('Записать ещё раз') : tr('Записать себя')}<Kbd>R</Kbd></button>
      {on && <><span className="level" aria-hidden="true"><i ref={level} /></span><b role="status">{st === 'rec' ? tr('Говорите') : ''}</b></>}
      {r?.file && <button onClick={() => play(null, { url: `/voice/${r.file}` })}>{tr('Моя запись')}<Kbd>M</Kbd></button>}{r && <button onClick={() => play(audio, { rate })}>{tr('Диктор')}<Kbd>{tr('пробел')}</Kbd></button>}</div>
    {err && <Msg>{err}</Msg>}{r && !r.error && <VoiceFeedback r={r} />}
  </div>;
}
