import { useState } from 'react';
import { DrillOption, drills } from '@pack/web.jsx';
import { DrillRun } from '../steps/Drill.jsx';
import Intro from '../steps/Intro.jsx';
import { Recorder } from '../Recorder.jsx';
import { Kbd, Loading, Speaker, useApp, useKeys, useLoad } from '../ui.jsx';
import { play } from '../audio.js';

/** Тренажёр: на слух и голосом. */
export default function Trainer({ part }) {
  const { setSettings, go } = useApp();
  const [run, setRun] = useState(null), [last, setLast] = useState(null);
  if (part === 'intro') return <Intro state={{}} save={() => {}} last="Готово" done={() => { setSettings({ intro: true }); go('/tones'); }} />;
  if (run?.how === 'ear') return <DrillRun key={run.k} url={`/drills?n=15&set=${run.set.id}`} title={run.set.title} done={(r) => { setLast({ ...r, title: run.set.title }); setRun(null); }} />;
  if (run?.how === 'voice') return <Say set={run.set} close={() => setRun(null)} />;
  return <section><h1>{drills.title}</h1><p className="lead">{drills.lead}</p><p><a href={`#${drills.explain.path}`}>{drills.explain.label}</a></p>{last?.total > 0 && <p className="msg ok" role="status">{last.title}: верно {last.right} из {last.total}. Ошибки придут в повторение.</p>}
    <ul className="sets">{drills.sets.map((s) => <li key={s.id}><h3>{s.title}</h3><p className="soft">{s.note}</p><div className="row"><button className="main" onClick={() => setRun({ set: s, how: 'ear', k: Date.now() })}>На слух</button><button onClick={() => setRun({ set: s, how: 'voice' })}>Голосом</button></div></li>)}</ul></section>;
}
function Say({ set, close }) {
  const { data, error } = useLoad(`/drills?n=12&set=${set.id}`), [i, setI] = useState(0), [busy, setBusy] = useState(false), c = data?.[i];
  const next = () => { if (busy || !data) return; if (i + 1 >= data.length) close(); else setI(i + 1); };
  useKeys({ Space: () => c && !busy && play(c.audio), Enter: next, ArrowRight: next, Escape: close });
  if (!c) return <Loading error={error} />; const right = c.options.find((o) => o.value === c.answer);
  return <section><p className="crumbs"><button className="link" onClick={close}>{drills.title}</button> · {set.title} голосом</p><p className="soft">{i + 1} из {data.length}</p>
    <div className="say center"><DrillOption o={set.id === 'pair' ? { ...right, sub: c.w } : right} big /><Speaker audio={c.audio} big rate={1} kbd="пробел" label="Послушать диктора" /></div>
    <Recorder key={c.audio} audio={c.audio} onState={(x) => setBusy(x !== 'idle')} /><button className="next" disabled={busy} onClick={next}>{i + 1 < data.length ? 'Следующее' : 'Закончить'}<Kbd>Enter</Kbd></button></section>;
}
