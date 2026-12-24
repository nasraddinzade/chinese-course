import { tr } from './i18n.jsx';
import { Component, useCallback, useEffect, useMemo, useState } from 'react';
import { Mark, drills, setKnownSigns, signs } from '@pack/web.jsx';
import { api } from './api.js';
import { stop } from './audio.js';
import { AppCtx, Loading, WordCard, mixed } from './ui.jsx';
import Today from './screens/Today.jsx';
import Session from './screens/Session.jsx';
import Course from './screens/Course.jsx';
import Lesson from './screens/Lesson.jsx';
import Points from './screens/Points.jsx';
import Trainer from './screens/Trainer.jsx';
import Signs from './screens/Signs.jsx';
import Progress from './screens/Progress.jsx';
import Settings from './screens/Settings.jsx';
import Reset from './screens/Reset.jsx';
import Review from './steps/Review.jsx';

const NAV = [['/', tr('Сегодня')], ['/course', tr('Курс')], ['/signs', signs.title], ['/points', tr('Грамматика')], ['/tones', drills.title], ['/review', tr('Повторение')], ['/progress', tr('Успехи')], ['/settings', tr('Настройки')]];
const here = () => location.hash.replace(/^#/, '') || '/';

/** Ошибка в одном экране не должна прятать всё приложение. */
class Guard extends Component {
  state = { e: null };
  static getDerivedStateFromError(e) { return { e }; }
  render() { return this.state.e ? <div className="msg err" role="alert"><p>{tr('Экран сломался: {why}', { why: this.state.e.message })}</p><p>{tr('Место в занятии сохранено.')}</p><button onClick={() => location.reload()}>{tr('Обновить страницу')}</button></div> : this.props.children; }
}

export default function App() {
  const [path, setPath] = useState(here), [state, setState] = useState(null), [error, setError] = useState(''), [word, setWord] = useState(null);
  const load = useCallback(() => api('/state').then((s) => { setState(s); setError(''); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); const f = () => { stop(); setWord(null); setPath(here()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, [load]);
  const settings = state?.settings, theme = settings?.theme;
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => { document.documentElement.dataset.theme = theme === 'auto' || !theme ? (m.matches ? 'dark' : 'light') : theme; }; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [theme]);
  const ctx = useMemo(() => ({ state, settings, reload: load, go: (p) => { location.hash = p; }, openWord: (token, from) => setWord({ token, from }),
    setSettings: (patch) => { setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })); api('/settings', { method: 'PUT', body: patch }).catch((e) => setError(e.message)); } }), [state, load]);
  setKnownSigns(state?.signs?.known || []);
  if (!state) return <main className="page"><Loading error={error} />{error && <button onClick={load}>{tr('Попробовать снова')}</button>}</main>;
  const [, a, b, c] = path.split('/'), screen = a === 'session' ? <Session /> : a === 'course' ? <Course /> : a === 'day' ? <Lesson key={b} id={b} step={c || undefined} /> : a === 'points' ? <Points id={b} /> : a === 'tones' ? <Trainer part={b} /> : a === 'review' ? <Review state={{}} save={() => {}} done={() => { location.hash = '/'; }} /> : a === 'signs' ? <Signs part={b} /> : a === 'progress' ? <Progress /> : a === 'settings' ? <Settings /> : a === 'reset' ? <Reset scope={b} id={c} /> : <Today />;
  document.title = state.pack.title;
  const root = '/' + (a === 'day' ? 'course' : a === 'reset' ? 'settings' : a || '');
  return <AppCtx.Provider value={ctx}><div className={`shell ${a === 'session' ? 'focus' : ''}`}>
    <header className="side"><a className="brand" href="#/"><Mark /><span>{mixed(state.pack.title)}</span></a>{a !== 'session' && <nav aria-label={tr('Разделы')}>{NAV.filter(([p]) => p !== '/signs' || state.signs).map(([p, t]) => <a key={p} href={'#' + p} aria-current={root === p ? 'page' : undefined}>{t}{p === '/review' && state.due > 0 && <small>{state.due}</small>}</a>)}</nav>}</header>
    <main className="page">{error && <div className="msg err" role="alert">{error}</div>}<Guard key={a === 'reset' ? a : path}>{screen}</Guard></main>
    {word && <WordCard token={word.token} from={word.from} close={() => setWord(null)} />}
  </div></AppCtx.Provider>;
}
