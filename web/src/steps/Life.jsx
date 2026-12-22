import { tr } from '../i18n.jsx';
import { Kbd, Phrase, Speaker, useKeys } from '../ui.jsx';
const BASIS = { official: tr('официально'), press: tr('пресса'), guide: tr('путеводитель'), people: tr('опыт людей') }, RU = { script: true, reading: true };
export default function Life({ day, done }) {
  useKeys({ Enter: () => done() }); const r = day.real, second = day.id.endsWith('.2'), know = day.know.filter((_, i) => (i % 2 === 1) === second);
  return <section><h2>{tr('В жизни')}</h2><p className="lead">{r.can}</p>
    <h3>{tr('Так вам ответят')}</h3><ul className="examples">{r.hear.map((h) => <li key={h.text}><Speaker audio={h.audio} /><div><Phrase x={h} show={RU} plain /><p className="soft">{h.ru}{h.who && ` (${h.who})`}</p></div></li>)}</ul>
    <h3>{tr('Если что-то пошло не так')}</h3><p>{r.twist}</p><div className="row nowrap"><Speaker audio={r.save.audio} /><div><Phrase x={r.save} show={RU} plain /><p className="soft">{r.save.ru}</p></div></div>
    <h3>{tr('Надписи на экране')}</h3><table className="wordlist"><tbody>{r.screen.map((x) => <tr key={x.text}><td><Phrase x={x} show={RU} plain /></td><td>{x.ru}</td><td className="soft">{x.where}</td></tr>)}</tbody></table>
    {know.length > 0 && <><h3>{tr('Полезно знать')}</h3><ul className="know">{know.map((k) => <li key={k.fact}>{k.fact} <a href={k.url} target="_blank" rel="noreferrer">{BASIS[k.basis] || tr('источник')}</a></li>)}</ul></>}
    <button className="main next" onClick={() => done()}>{tr('Дальше')}<Kbd>Enter</Kbd></button></section>;
}
