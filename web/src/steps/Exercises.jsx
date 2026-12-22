import { tr } from '../i18n.jsx';
import { useState } from 'react';
import { Bar } from '../ui.jsx';
import { Exercise } from '../Exercise.jsx';

/** Неверные упражнения возвращаются в конце один раз: ошибку надо исправить сегодня же. */
export default function Exercises({ day, state, save, done }) {
  const [s, set] = useState({ pos: state.pos || 0, right: state.right || 0, again: state.again || [] }), order = [...day.exercises.map((e) => e.id), ...s.again], id = order[s.pos], e = day.exercises.find((x) => x.id === id), repeat = s.pos >= day.exercises.length;
  const onDone = (ok) => { const n = { pos: s.pos + 1, right: s.right + (ok && !repeat ? 1 : 0), again: ok || repeat ? s.again : [...s.again, id] }; if (n.pos >= day.exercises.length + n.again.length) return done({ ...n, total: day.exercises.length }); set(n); save(n); scrollTo(0, 0); };
  if (!e) return <section><h2>{tr('Упражнения')}</h2><p>{tr('Всё сделано.')}</p><button className="main" onClick={() => done()}>{tr('Дальше')}</button></section>;
  return <section><h2>{tr('Упражнения')}</h2><Bar value={s.pos / order.length} label={tr('Упражнения')} /><p className="soft">{repeat ? tr('Ещё раз то, где была ошибка') : tr('{n} из {all}', { n: s.pos + 1, all: day.exercises.length })}</p><Exercise key={`${id}-${s.pos}`} e={e} onDone={onDone} /></section>;
}
