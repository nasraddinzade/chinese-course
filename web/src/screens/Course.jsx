import { tr } from '../i18n.jsx';
import { Loading, useLoad, mixed } from '../ui.jsx';
export default function Course() {
  const { data, error } = useLoad('/course'); if (!data) return <Loading error={error} />;
  const next = data.flatMap((l) => (l.ready ? l.days : [])).find((d) => !d.done)?.id, by = Map.groupBy(data, (l) => l.level);
  return <section><h1>{tr('Курс')}</h1><p className="lead">{tr('Уроков {all}, каждый на два дня. Готово пока {n}, остальные пишутся тем же способом.', { all: data.length, n: data.filter((l) => l.ready).length })}</p>
    {[...by].map(([lv, ls]) => <div key={lv}><h2>{lv}</h2><ol className="course">{ls.map((l) => <li key={l.n} className={l.ready ? '' : 'later'}><span className="n">{l.n}</span><div><b>{mixed(l.title)}</b><p className="soft">{mixed(l.can)}</p>{l.ready && <p className="days">{l.days.map((d, i) => { const n = Object.keys(d.steps).length; return <a key={d.id} className={d.id === next ? 'next' : ''} href={`#/day/${d.id}`}>{d.done ? '✓ ' : ''}{tr('День {n}', { n: i + 1 })}{!d.done && n > 0 ? `, ${tr('{n} из {all}', { n, all: 7 })}` : ''}</a>; })}</p>}</div></li>)}</ol></div>)}</section>;
}
