import { useEffect } from 'react';
import { Kbd, plural, useApp, useKeys } from '../ui.jsx';
import { STEP } from './Lesson.jsx';

export default function Today() {
  const { state, go, reload } = useApp(), { session, plan, game, due, finishedToday } = state, open = session || plan, lessons = open.steps.filter((s) => s.day);
  useEffect(() => { reload(); }, []);
  const start = () => go('/session'); useKeys({ Enter: start });
  const left = session ? session.steps.slice(session.at).reduce((a, s) => a + s.minutes, 0) : plan.minutes, day = lessons[0]?.day;
  return <section className="today">
    <p className="soft">{game.streak.days > 0 ? `${plural(game.streak.days, 'день', 'дня', 'дней')} подряд${game.streak.today ? '' : '. Сегодня ещё не занимались'}` : 'Начните сегодня, и пойдёт счёт дней подряд'}</p>
    <h1>{session ? 'Продолжим с того же места' : finishedToday ? 'На сегодня всё. Можно ещё' : open.held ? 'Сначала вернём забытое' : 'Занятие готово'}</h1>
    {open.held && !session && <p className="lead">Накопилось {plural(due, 'карточка', 'карточки', 'карточек')}. Сегодня повторяем часть, остальное разложено по дням. Новый урок подождёт.</p>}
    <button className="main start" onClick={start}>{session ? 'Продолжить занятие' : 'Начать занятие'}<Kbd>Enter</Kbd></button>
    <p className="soft">{session ? 'Осталось примерно' : 'Примерно'} {plural(left, 'минута', 'минуты', 'минут')}</p>
    <ol className="route">{open.steps.map((s, i) => <li key={s.id} className={session && i < session.at ? 'done' : session && i === session.at ? 'now' : ''}><b>{STEP[s.kind]}</b><span className="soft">{s.kind === 'review' ? plural(Math.min(due, state.settings.reviewCap), 'карточка', 'карточки', 'карточек') : `${s.minutes} мин`}</span></li>)}</ol>
    {day && <p><a href={`#/day/${day}`}>Посмотреть урок {day.split('.')[0]} без занятия</a></p>}
  </section>;
}
