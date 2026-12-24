import { tr } from '../i18n.jsx';
import { useState } from 'react';
import { Kbd, Phrase, Speaker, useKeys, mixed } from '../ui.jsx';
import { Exercise, T } from '../Exercise.jsx';
import { api } from '../api.js';
import { NoteBody } from './Note.jsx';

const record = (g) => (ok) => api('/answer', { body: { kind: 'point', ref: g.id, ok, data: { from: 'lesson' } } }).catch(() => {});
/** Объяснение конструкции: откуда она, что значит, примеры и ошибки. said — реплики диалога, где она звучит. */
export function PointBody({ g, said, quiz }) {
  const [run, setRun] = useState(false);
  if (run) return <><h3>{mixed(g.title)}</h3><Exercise e={g.exercise} onAnswer={record(g)} onDone={() => setRun(false)} /></>;
  return <div className="point"><p className="tags"><span>{g.level || `HSK ${g.hsk}`}</span></p><h3>{mixed(g.title)}</h3><p className="pattern" lang="zh-CN">{mixed(g.pattern)}</p>
    {said?.length > 0 && <div className="said">{said.map(({ line, part }, i) => <div key={i} className="row nowrap"><Speaker audio={line.audio} /><div><Phrase x={line} marks={[part]} show={{ reading: true, script: true }} /><p className="soft">{mixed(line.who)}: {mixed(line.ru)}</p></div></div>)}</div>}
    <p className="explain">{mixed(g.explain)}</p>
    <h4>{tr('Ещё примеры')}</h4><ul className="examples">{g.examples.map((e, i) => <li key={i}><Speaker audio={e.audio} label={tr('Прослушать пример')} /><div><Phrase x={e} show={{ script: true, reading: true }} /><p className="soft">{mixed(e.ru)}</p></div></li>)}</ul>
    <h4>{tr('Где ошибаются')}</h4><ul className="mistakes">{g.mistakes.map((m, i) => <li key={i}><p><span className="bad" aria-label={tr('Неверно')}>✗</span> <s><T s={m.wrong} rich={g.rich} size="s" /></s></p><p><span className="good" aria-label={tr('Верно')}>✓</span> <T s={m.right} rich={g.rich} size="s" /></p><p className="soft">{mixed(m.why)}</p></li>)}</ul>
    {quiz && <button onClick={() => setRun(true)}>{tr('Упражнение')}</button>}</div>;
}
export const saidIn = (g, day) => g.lines.map((x) => ({ line: day.dialogue[x.n], part: x.part })).filter((x) => x.line);

export default function Grammar({ day, state, save, done }) {
  const noted = day.dialogue.filter((l) => l.note), pages = day.grammar.length + (noted.length ? 1 : 0), [i, setI] = useState(Math.min(state.pos || 0, Math.max(0, pages - 1))), [quiz, setQuiz] = useState(false), g = day.grammar[i];
  const ask = () => { setQuiz(true); scrollTo(0, 0); };
  const phrases = !g && noted.length > 0;
  useKeys(quiz ? {} : { Enter: () => (g ? ask() : done()) });
  const dots = pages > 1 && <div className="dots">{day.grammar.map((x, k) => <button key={x.id} aria-current={k === i} onClick={() => { setI(k); setQuiz(false); }}>{mixed(x.title)}</button>)}{noted.length > 0 && <button aria-current={phrases} onClick={() => { setI(day.grammar.length); setQuiz(false); }}>{tr('Почему так сказано')}</button>}</div>;
  if (phrases) return <section><h2>{tr('Грамматика')}</h2>{dots}<h3>{tr('Почему так сказано')}</h3><p>{tr('Перевод передаёт смысл, а не каждое слово. Здесь разобрано, как эти фразы устроены по-китайски и почему на вашем языке их говорят иначе.')}</p>{noted.map((l) => <NoteBody key={l.id} line={l} />)}<button className="main next" onClick={() => done()}>{tr('Дальше')}<Kbd>Enter</Kbd></button></section>;
  if (!g) return <section><h2>{tr('Грамматика')}</h2><p>{tr('Сегодня без новых конструкций: закрепляем пройденное.')}</p><button className="main" onClick={() => done()}>{tr('Дальше')}<Kbd>Enter</Kbd></button></section>;
  const next = () => { setQuiz(false); scrollTo(0, 0); if (i + 1 < pages) { setI(i + 1); save({ pos: i + 1 }); } else done(); };
  return <section><h2>{tr('Грамматика')}</h2>{dots}
    {quiz ? <><h3>{mixed(g.title)}</h3><Exercise key={g.id} e={g.exercise} onAnswer={record(g)} onDone={next} /></>
      : <><PointBody g={g} said={saidIn(g, day)} /><button className="main next" onClick={ask}>{tr('Проверить себя')}<Kbd>Enter</Kbd></button></>}</section>;
}
