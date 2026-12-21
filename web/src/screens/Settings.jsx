import { credits, toggles } from '@pack/web.jsx';
import { useApp } from '../ui.jsx';
const KEYS = [['Пробел', 'послушать или показать'], ['Enter, →', 'дальше'], ['1–5', 'выбрать вариант'], ['R', 'записать себя и закончить запись'], ['M', 'послушать свою запись'], ['A', 'вся сцена'], ['S', 'скорость 1,0 и 0,75'], ['V', 'взять слово в повторение'], ['B', 'повторять с текстом или на слух'], ...toggles.map((t) => [t.code.slice(3), `показать или скрыть: ${t.label.toLowerCase()}`])];
export default function Settings() {
  const { settings: s, setSettings } = useApp(), opt = (k, list) => <div className="seg" role="group">{list.map(([v, t]) => <button key={v} aria-pressed={s[k] === v} onClick={() => setSettings({ [k]: v })}>{t}</button>)}</div>;
  return <section><h1>Настройки</h1>
    <h3>Длина занятия</h3>{opt('minutes', [[30, '30 минут'], [45, '45 минут'], [60, '60 минут']])}<p className="soft">В коротком занятии нет тренировки тонов. Новый материал дня не сокращается.</p>
    <h3>Повторений в день, не больше</h3>{opt('reviewCap', [[20, '20'], [40, '40'], [60, '60']])}<p className="soft">Лишнее после пропуска раскладывается по следующим дням.</p>
    <h3>Скорость звука</h3>{opt('speed', [[0.75, '0,75'], [1, '1,0']])}
    <h3>Оформление</h3>{opt('theme', [['auto', 'Как в системе'], ['light', 'Светлое'], ['dark', 'Тёмное']])}
    <h3>Клавиши</h3><table className="wordlist"><tbody>{KEYS.map(([k, t]) => <tr key={t}><td><kbd>{k}</kbd></td><td>{t}</td></tr>)}</tbody></table>
    <h3>Чей это звук</h3><p className="soft">{credits}</p></section>;
}
