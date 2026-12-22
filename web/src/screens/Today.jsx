import { tr } from '../i18n.jsx';
import { useEffect } from 'react';
import { Kbd, plural, useApp, useKeys } from '../ui.jsx';
import { STEP } from './Lesson.jsx';

export default function Today() {
  const { state, go, reload } = useApp(), { session, plan, game, due, finishedToday } = state, open = session || plan, lessons = open.steps.filter((s) => s.day);
  useEffect(() => { reload(); }, []);
  const start = () => go('/session'); useKeys({ Enter: start });
  const left = session ? session.steps.slice(session.at).reduce((a, s) => a + s.minutes, 0) : plan.minutes, day = lessons[0]?.day;
  return <section className="today">
    <p className="soft">{game.streak.days > 0 ? `${tr('Подряд: {d}', { d: plural(game.streak.days, 'день', 'дня', 'дней') })}${game.streak.today ? '' : `. ${tr('Сегодня ещё не занимались')}`}` : tr('Начните сегодня, и пойдёт счёт дней подряд')}</p>
    <h1>{session ? tr('Продолжим с того же места') : finishedToday ? tr('На сегодня всё. Можно ещё') : open.held ? tr('Сначала вернём забытое') : tr('Занятие готово')}</h1>
    {open.held && !session && <p className="lead">{tr('Накопилось: {n}. Сегодня повторяем часть, остальное разложено по дням. Новый урок подождёт.', { n: plural(due, 'карточка', 'карточки', 'карточек') })}</p>}
    <button className="main start" onClick={start}>{session ? tr('Продолжить занятие') : tr('Начать занятие')}<Kbd>Enter</Kbd></button>
    <p className="soft">{session ? tr('Осталось примерно {n}', { n: plural(left, 'минута', 'минуты', 'минут') }) : tr('Примерно {n}', { n: plural(left, 'минута', 'минуты', 'минут') })}</p>
    <ol className="route">{open.steps.map((s, i) => <li key={s.id} className={session && i < session.at ? 'done' : session && i === session.at ? 'now' : ''}><b>{STEP[s.kind]}</b><span className="soft">{s.kind === 'review' ? plural(Math.min(due, state.settings.reviewCap), 'карточка', 'карточки', 'карточек') : tr('{n} мин', { n: s.minutes })}</span></li>)}</ol>
    {day && <p><a href={`#/day/${day}`}>{tr('Посмотреть урок {n} без занятия', { n: day.split('.')[0] })}</a></p>}
  </section>;
}
