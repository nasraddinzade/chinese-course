import { useState } from 'react';
import { AddButton, Loading, useLoad } from '../ui.jsx';
import { PointBody } from '../steps/Grammar.jsx';

const STATE = (p) => (p.box === null ? ['new', p.ready ? 'не начато' : 'впереди'] : p.box >= 5 ? ['known', 'усвоено'] : p.box >= 2 ? ['mid', 'закрепляется'] : ['weak', 'свежее']);
export default function Points({ id }) {
  const { data, error } = useLoad('/points'), [all, setAll] = useState(false);
  if (id) return <One id={id} />; if (!data) return <Loading error={error} />;
  const by = Map.groupBy(data, (p) => p.level), n = (k) => data.filter((p) => STATE(p)[0] === k).length;
  return <section><h1>Карта грамматики</h1><p className="lead">Усвоено {n('known')}, закрепляется {n('mid')}, свежих {n('weak')} из {data.length}.</p>
    <div className="legendrow">{[['weak', 'свежее'], ['mid', 'закрепляется'], ['known', 'усвоено'], ['new', 'не начато']].map(([k, t]) => <span key={k}><i className={`cell ${k}`} />{t}</span>)}</div>
    <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Показать и будущие</label>
    {[...by].map(([lv, ps]) => { const list = ps.filter((p) => all || p.ready); return list.length > 0 && <div key={lv}><h2>{lv}</h2><ul className="map">{list.map((p) => { const [k, t] = STATE(p); return <li key={p.id}>{p.ready ? <a href={`#/points/${p.id}`} className={k}><b>{p.title}</b><span className="zh s" lang="zh-CN">{p.pattern}</span><small>{t}{p.right + p.wrong > 0 && `, верно ${p.right} из ${p.right + p.wrong}`}</small></a> : <div className="later"><b>{p.title}</b><small>день {p.day}</small></div>}</li>; })}</ul></div>; })}</section>;
}
function One({ id }) {
  const { data: g, error } = useLoad(`/points/${id}`); if (!g) return <Loading error={error} />;
  return <section><p className="crumbs"><a href="#/points">Карта грамматики</a> · <a href={`#/day/${g.day}/grammar`}>урок {g.lesson}</a></p><PointBody g={g} said={g.said} quiz /><AddButton kind="point" id={g.id} /></section>;
}
