import { tr } from '../i18n.jsx';
import { useState } from 'react';
import { AddButton, Loading, useLoad, mixed } from '../ui.jsx';
import { PointBody } from '../steps/Grammar.jsx';

const STATE = (p) => (p.box === null ? ['new', p.ready ? tr('не начато') : tr('впереди')] : p.box >= 5 ? ['known', tr('усвоено')] : p.box >= 2 ? ['mid', tr('закрепляется')] : ['weak', tr('свежее')]);
export default function Points({ id }) {
  const { data, error } = useLoad('/points'), [all, setAll] = useState(false);
  if (id) return <One id={id} />; if (!data) return <Loading error={error} />;
  const by = Map.groupBy(data, (p) => p.level), n = (k) => data.filter((p) => STATE(p)[0] === k).length;
  return <section><h1>{tr('Карта грамматики')}</h1><p className="lead">{tr('Усвоено {a}, закрепляется {b}, свежих {c}. Всего {all}.', { a: n('known'), b: n('mid'), c: n('weak'), all: data.length })}</p>
    <div className="legendrow">{[['weak', tr('свежее')], ['mid', tr('закрепляется')], ['known', tr('усвоено')], ['new', tr('не начато')]].map(([k, t]) => <span key={k}><i className={`cell ${k}`} />{t}</span>)}</div>
    <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> {tr('Показать и будущие')}</label>
    {[...by].map(([lv, ps]) => { const list = ps.filter((p) => all || p.ready); return list.length > 0 && <div key={lv}><h2>{lv}</h2><ul className="map">{list.map((p) => { const [k, t] = STATE(p); return <li key={p.id}>{p.ready ? <a href={`#/points/${p.id}`} className={k}><b>{mixed(p.title)}</b><span className="zh s" lang="zh-CN">{mixed(p.pattern)}</span><small>{t}{p.right + p.wrong > 0 && `, ${tr('верно {n} из {all}', { n: p.right, all: p.right + p.wrong })}`}</small></a> : <div className="later"><b>{mixed(p.title)}</b><small>{tr('день {n}', { n: p.day })}</small></div>}</li>; })}</ul></div>; })}</section>;
}
function One({ id }) {
  const { data: g, error } = useLoad(`/points/${id}`); if (!g) return <Loading error={error} />;
  return <section><p className="crumbs"><a href="#/points">{tr('Карта грамматики')}</a> · <a href={`#/day/${g.day}/grammar`}>{tr('урок {n}', { n: g.lesson })}</a></p><PointBody g={g} said={g.said} quiz /><AddButton kind="point" id={g.id} /></section>;
}
