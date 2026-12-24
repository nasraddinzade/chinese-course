// Разбор фразы: что стоит в китайской дословно, какой смысл в итоге и почему на языке ученика это говорят иначе.
import { tr } from '../i18n.jsx';
import { Phrase, Speaker, mixed } from '../ui.jsx';

export function NoteBody({ line }) {
  const { note } = line, words = (line.tokens || []).filter((t) => t.ru);
  return <div className="note">
    <div className="row nowrap"><Speaker audio={line.audio} /><Phrase x={line} size="m" show={{ script: true, reading: true }} /></div>
    <dl className="gloss">{words.map((t, i) => <div key={i}><dt><Phrase x={{ text: t.w, tokens: [t] }} size="s" plain show={{ reading: true }} /></dt><dd>{mixed(t.ru)}</dd></div>)}</dl>
    <p><span className="soft">{tr('Дословно:')}</span> {mixed(note.literal)}</p><p><span className="soft">{tr('По смыслу:')}</span> <b>{mixed(line.ru)}</b></p>
    <p className="explain">{mixed(note.note)}</p>
    {note.example && <div className="row nowrap like"><Speaker audio={note.example.audio} label={tr('Прослушать пример')} /><div><p className="soft">{tr('Так же устроено:')}</p><Phrase x={note.example} show={{ script: true, reading: true }} /><p className="soft">{mixed(note.example.ru)}</p></div></div>}
  </div>;
}
