import { Bar, Loading, plural, useLoad } from '../ui.jsx';
const day = (s, o) => new Date(`${s}T12:00`).toLocaleDateString('ru', o), KIND = { word: 'Слова', line: 'Фразы', point: 'Грамматика', drill: 'Тоны' };
export default function Progress() {
  const { data: p, error } = useLoad('/progress'); if (!p) return <Loading error={error} />;
  const g = p.game, pts = new Map(g.calendar.map((c) => [c.day, c.points])), days = Array.from({ length: 28 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 27 + i); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return [k, pts.get(k) || 0]; }), top = Math.max(1, ...p.ahead.map((a) => a.n));
  return <section><h1>Успехи</h1>
    <div className="level"><div><b className="num">{g.level}</b><span>{g.title}</span></div><div><Bar value={g.progress} label="Опыт до следующего уровня" /><p className="soft">{g.xp} опыта, до уровня {g.level + 1} ещё {g.to - g.xp}</p></div></div>
    <dl className="stats"><div><dt>Уроки</dt><dd>{p.lessons.done}<small> из {p.lessons.total}</small></dd></div><div><dt>Учебные дни</dt><dd>{p.days.done}<small> из {p.days.ready} готовых</small></dd></div><div><dt>Слова</dt><dd>{p.words.met}<small>, прочно {p.words.learned}</small></dd></div><div><dt>Конструкции</dt><dd>{p.points.met}<small> из {p.points.total}, прочно {p.points.learned}</small></dd></div><div><dt>Фразы вслух</dt><dd>{p.lines.met}<small>, прочно {p.lines.learned}</small></dd></div><div><dt>Дней подряд</dt><dd>{g.streak.days}</dd></div></dl>
    <h2>Последние четыре недели</h2><ol className="cal">{days.map(([d, n]) => <li key={d} className={n > 100 ? 'c3' : n > 40 ? 'c2' : n ? 'c1' : ''} title={`${day(d, { day: 'numeric', month: 'long' })}: ${n} опыта`}><span className="sr">{day(d, { day: 'numeric', month: 'long' })}: {n} опыта</span></li>)}</ol>
    <h2>Повторения на неделю</h2><ol className="ahead">{p.ahead.map((a, i) => <li key={a.day}><span>{i ? day(a.day, { weekday: 'short' }) : 'сегодня'}</span><i style={{ width: `${(a.n / top) * 70}%` }} /><b>{a.n}</b></li>)}</ol>
    {p.accuracy.length > 0 && <><h2>Верных ответов за две недели</h2><table className="wordlist"><tbody>{p.accuracy.map((a) => <tr key={a.kind}><td>{KIND[a.kind]}</td><td>{Math.round((a.ok / a.n) * 100)} %</td><td className="soft">{plural(a.n, 'ответ', 'ответа', 'ответов')}</td></tr>)}</tbody></table></>}
    <p className="soft">«Прочно» значит, что вы вспомнили это после перерыва в восемь дней.</p></section>;
}
