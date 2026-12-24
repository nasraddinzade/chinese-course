// Слова, которые встретятся в примерах: увидеть, услышать, понять. Учить наизусть не просим, но взять в повторение можно.
import { useState } from 'react';
import { api } from '../api.js';
import { tr } from '../i18n.jsx';
import { Msg, Phrase, Speaker, mixed } from '../ui.jsx';

export function WordTable({ words }) {
  const [state, set] = useState(''), all = async () => { set('busy'); try { for (const w of words) await api('/items', { body: { kind: 'word', ref: `w-${w.w}` } }); set('done'); } catch (e) { set(e.message); } };
  return <div className="newwords"><ul>{words.map((w) => <li key={w.w}><Speaker audio={w.audio} rate={1} label={tr('Слово {w}', { w: w.w })} /><Phrase x={w} show={{ force: true, reading: true }} /><span>{mixed(w.ru)}</span></li>)}</ul>
    {state && !['busy', 'done'].includes(state) && <Msg>{state}</Msg>}<button disabled={!!state} onClick={all}>{state === 'done' ? tr('✓ В повторении') : tr('Взять все в повторение')}</button></div>;
}
