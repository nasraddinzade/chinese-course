import { tr } from '../i18n.jsx';
import { useState } from 'react';
import { Kbd, Phrase, Speaker, useKeys, mixed } from '../ui.jsx';
import { NoteSheet } from './Dialogue.jsx';
import { WordTable } from './WordTable.jsx';
const BASIS = { official: tr('официально'), press: tr('пресса'), guide: tr('путеводитель'), people: tr('опыт людей') }, RU = { script: true, reading: true };
/** Фраза: на любое слово можно нажать, а рядом разбор, почему она устроена так. */
const Said = ({ x, who, onNote }) => <><Speaker audio={x.audio} /><div><Phrase x={x} show={RU} /><p className="soft">{mixed(x.ru)}{who && ` (${who})`}</p>{x.note && <p className="points flat"><button className="whybtn" onClick={() => onNote(x)}>{tr('Почему так?')}</button></p>}</div></>;

export default function Life({ day, done }) {
  const [note, setNote] = useState(null); useKeys({ Enter: () => done() }); const r = day.real, second = day.id.endsWith('.2'), know = day.know.filter((_, i) => (i % 2 === 1) === second);
  return <section><h2>{tr('В жизни')}</h2><p className="lead">{mixed(r.can)}</p>
    {r.words?.length > 0 && <><h3>{tr('Новые слова этого раздела')}</h3><p className="soft">{tr('Сначала слова, потом фразы с ними.')}</p><WordTable words={r.words} /></>}
    <h3>{tr('Так вам ответят')}</h3><ul className="examples">{r.hear.map((h) => <li key={h.text}><Said x={h} who={h.who} onNote={setNote} /></li>)}</ul>
    <h3>{tr('Если что-то пошло не так')}</h3><p>{mixed(r.twist)}</p><div className="row nowrap"><Said x={r.save} onNote={setNote} /></div>
    <h3>{tr('Надписи на экране')}</h3><table className="wordlist"><tbody>{r.screen.map((x) => <tr key={x.text}><td><Phrase x={x} show={{ force: true, reading: true }} plain /></td><td>{mixed(x.ru)}</td><td className="soft">{mixed(x.where)}</td></tr>)}</tbody></table>
    {know.length > 0 && <><h3>{tr('Полезно знать')}</h3><ul className="know">{know.map((k) => <li key={k.fact}>{mixed(k.fact)} <a href={k.url} target="_blank" rel="noreferrer">{BASIS[k.basis] || tr('источник')}</a></li>)}</ul></>}
    <button className="main next" onClick={() => done()}>{tr('Дальше')}<Kbd>Enter</Kbd></button>{note && <NoteSheet line={note} close={() => setNote(null)} />}</section>;
}
