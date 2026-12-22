import { tr, getLang } from '../i18n.jsx';
import { credits, toggles } from '@pack/web.jsx';
import { useState } from 'react';
import { api } from '../api.js';
import { LANGS } from '../i18n.jsx';
import { Msg, useApp } from '../ui.jsx';
const KEYS = [[tr('Пробел'), tr('послушать или показать')], ['Enter, →', tr('дальше')], ['1–5', tr('выбрать вариант')], ['R', tr('записать себя и закончить запись')], ['M', tr('послушать свою запись')], ['A', tr('вся сцена')], ['S', tr('скорость 1,0 и 0,75')], ['V', tr('взять слово в повторение')], ['B', tr('повторять с текстом или на слух')], ...toggles.map((t) => [t.code.slice(3), tr('показать или скрыть: {what}', { what: t.label.toLocaleLowerCase(getLang()) })])];
export default function Settings() {
  const { settings: s, setSettings } = useApp(), opt = (k, list) => <div className="seg" role="group">{list.map(([v, t]) => <button key={v} aria-pressed={s[k] === v} onClick={() => setSettings({ [k]: v })}>{t}</button>)}</div>;
  const lang = getLang(), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  /** Язык меняется целиком: подписи, уроки и сообщения. Прогресс общий, поэтому просто сохраняем и загружаем страницу заново. */
  const choose = async (v) => { if (v === lang) return; setBusy(true); try { await api('/settings', { method: 'PUT', body: { lang: v } }); location.reload(); } catch (e) { setErr(e.message); setBusy(false); } };
  return <section><h1>{tr('Настройки')}</h1>
    <h3>{lang === 'ru' ? 'Язык' : tr('Язык')}{lang !== 'en' && ' / Language'}</h3><div className="seg" role="group" aria-label="Language">{LANGS.map(([v, t]) => <button key={v} lang={v} aria-pressed={lang === v} disabled={busy} onClick={() => choose(v)}>{t}</button>)}</div>{err && <Msg>{err}</Msg>}
    <h3>{tr('Занятие')}</h3>{opt('minutes', [[45, tr('Полное, около 45 минут')], [30, tr('Короче, без тренировки тонов')]])}<p className="soft">{tr('Новый материал дня не сокращается ни в одном режиме.')}</p>
    <h3>{tr('Повторений в день, не больше')}</h3>{opt('reviewCap', [[20, '20'], [40, '40'], [60, '60']])}<p className="soft">{tr('Лишнее после пропуска раскладывается по следующим дням.')}</p>
    <h3>{tr('Скорость звука')}</h3>{opt('speed', [[0.75, '0,75'], [1, '1,0']])}
    <h3>{tr('Оформление')}</h3>{opt('theme', [['auto', tr('Как в системе')], ['light', tr('Светлое')], ['dark', tr('Тёмное')]])}
    <h3>{tr('Клавиши')}</h3><table className="wordlist"><tbody>{KEYS.map(([k, t]) => <tr key={t}><td><kbd>{k}</kbd></td><td>{t}</td></tr>)}</tbody></table>
    <h3>{tr('Начать заново')}</h3><p><a href="#/reset">{tr('Обнулить день, урок или весь курс')}</a></p><p className="soft">{tr('Случайно не получится: понадобится вписать подтверждение.')}</p>
    <h3>{tr('Чей это звук')}</h3><p className="soft">{credits}</p></section>;
}
