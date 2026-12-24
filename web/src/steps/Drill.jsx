import { tr } from '../i18n.jsx';
import { useEffect, useState } from 'react';
import { DrillOption, drills } from '@pack/web.jsx';
import { api } from '../api.js';
import { Bar, Kbd, Loading, Speaker, useKeys, useLoad, mixed } from '../ui.jsx';
import { play } from '../audio.js';

export function DrillCard({ c, onDone }) {
  const [res, setRes] = useState(null), hear = (o) => o.audio && play(o.audio);
  const pick = (o) => { if (!o) return; if (res) return hear(o); const ok = o.value === c.answer; setRes({ ok, chosen: o }); if (!ok) (async () => { if ((await play(c.audio)) === 'ended' && o.audio) await play(o.audio); })(); };
  const next = () => res && onDone(res.ok);
  useEffect(() => { play(c.audio); }, [c]);
  useKeys({ Space: () => play(c.audio), Enter: next, ArrowRight: next, ...Object.fromEntries(c.options.map((o, i) => [`Digit${i + 1}`, () => pick(o)])) });
  return <div className="exercise drill"><div className="say"><Speaker audio={c.audio} big rate={1} kbd={tr('пробел')} label={tr('Послушать ещё раз')} /><span>{mixed(c.prompt)}</span></div>
    <div className="options across">{c.options.map((o, i) => <button key={o.value} className={res ? (o.value === c.answer ? 'right' : res.chosen === o ? 'wrong' : '') : ''} onClick={() => pick(o)}><Kbd>{i + 1}</Kbd><DrillOption o={o} /></button>)}</div>
    <div className="verdict" aria-live="polite">{res && <><p className={res.ok ? 'good' : 'bad'}><b>{res.ok ? tr('Верно.') : tr('Нет.')}</b> {c.w && <><span className="zh s" lang="zh-CN">{c.w}</span> </>}<span className="py">{c.py}</span>{c.ru && `, ${c.ru}`}</p>{c.why && <p>{mixed(c.why)}</p>}{!res.ok && res.chosen.audio && <p className="soft">{tr('Сначала прозвучало верное, потом ваш вариант. Нажимайте на варианты, чтобы сравнить ещё раз.')}</p>}<button className="main" onClick={next}>{tr('Дальше')}<Kbd>Enter</Kbd></button></>}</div></div>;
}

export function DrillRun({ url = '/drills?n=12', state = {}, save = () => {}, done, title = drills.title }) {
  const { data, error } = useLoad(url), [n, setN] = useState({ pos: state.pos || 0, right: state.right || 0 });
  if (!data) return <section><h2>{title}</h2><Loading error={error} /></section>;
  if (!data.length) return <Empty title={title} done={() => done({})} />;
  const c = data[Math.min(n.pos, data.length - 1)];
  const next = (ok) => { api('/answer', { body: { kind: 'drill', ref: c.ref, ok } }).catch(() => {}); const m = { pos: n.pos + 1, right: n.right + (ok ? 1 : 0) }; if (m.pos >= data.length) return done({ ...m, total: data.length }); setN(m); save(m); };
  return <section><h2>{title}</h2><p className="soft">{drills.reminder} <a href={`#${drills.explain.path}`}>{drills.explain.label}</a></p><Bar value={n.pos / data.length} label={title} /><p className="soft">{tr('{n} из {all}', { n: n.pos + 1, all: data.length })}</p><DrillCard key={`${c.ref}-${n.pos}`} c={c} onDone={next} /></section>;
}
const Empty = ({ title, done }) => { useKeys({ Enter: done }); return <section><h2>{title}</h2><p>{tr('Записей для тренировки пока нет. Озвучьте уроки: npm run voice.')}</p><button className="main" onClick={done}>{tr('Дальше')}<Kbd>Enter</Kbd></button></section>; };
export default DrillRun;
