// Шаги дня. Одни и те же экраны работают и внутри занятия, и при свободном просмотре урока.
import { tr } from '../i18n.jsx';
import { useState } from 'react';
import { signs } from '@pack/web.jsx';
import { api } from '../api.js';
import { Loading, Msg, useApp, useLoad, mixed } from '../ui.jsx';
import Dialogue from '../steps/Dialogue.jsx';
import Words from '../steps/Words.jsx';
import Grammar from '../steps/Grammar.jsx';
import Exercises from '../steps/Exercises.jsx';
import Shadow from '../steps/Shadow.jsx';
import Listen from '../steps/Listen.jsx';
import Life from '../steps/Life.jsx';

export const STEP = { intro: tr('Введение'), review: tr('Повторение'), drill: tr('Тоны'), signs: signs.title, dialogue: tr('Диалог'), words: tr('Слова'), grammar: tr('Грамматика'), exercises: tr('Упражнения'), shadow: tr('Вслух'), listen: tr('Слушаем'), life: tr('В жизни'), summary: tr('Итог') };
export const DayStep = { dialogue: Dialogue, words: Words, grammar: Grammar, exercises: Exercises, shadow: Shadow, listen: Listen, life: Life };

export default function Lesson({ id, step = 'dialogue' }) {
  const { data: day, error, set } = useLoad(`/day/${id}`), { go } = useApp(), [err, setErr] = useState('');
  if (!day) return <Loading error={error} />;
  const Step = DayStep[step] || Dialogue, i = day.steps.indexOf(step), [n, d] = id.split('.');
  const done = async () => { try { const r = await api(`/day/${id}/step`, { body: { kind: step } }); setErr(''); set({ ...day, progress: { steps: r.steps, done: r.done } }); go(i + 1 < day.steps.length ? `/day/${id}/${day.steps[i + 1]}` : '/course'); } catch (e) { setErr(e.message); } };
  return <><p className="crumbs"><a href="#/course">{tr('Курс')}</a> · {tr('Урок {n}, день {d}', { n, d })}. {mixed(day.lessonTitle)}</p>
    <nav className="tabs" aria-label={tr('Части урока')}>{day.steps.map((s) => <a key={s} href={`#/day/${id}/${s}`} aria-current={s === step ? 'page' : undefined}>{day.progress.steps[s] && <span aria-label={tr('пройдено')}>✓ </span>}{STEP[s]}</a>)}</nav>
    {err && <Msg>{err}</Msg>}<Step key={step} day={day} state={{}} save={() => {}} done={done} /></>;
}
