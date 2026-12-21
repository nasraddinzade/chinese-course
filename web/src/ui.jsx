// Общие детали интерфейса: горячие клавиши, кнопка звука, карточка слова, показ текста по настройкам.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Script, soundNote, toggles } from '@pack/web.jsx';
import { api } from './api.js';
import { play, stop } from './audio.js';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

const stack = []; let order = 0;
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'checkbox';
  // Кнопка в фокусе сама отвечает на Enter и пробел: клавиша не должна сработать дважды.
  if (e.target.tagName === 'BUTTON' && e.code === 'Enter') return;
  for (let i = stack.length - 1; i >= 0; i--) { const m = stack[i].current, f = m[e.code]; if (f && (!typing || m.typing?.includes(e.code))) { e.preventDefault(); if (!e.repeat) f(e); return; } if (m.modal) return; }
});
// Клик мышью не оставляет фокус на кнопке, иначе Enter нажимал бы её снова вместо «Дальше». У Tab всё как обычно.
addEventListener('click', (e) => { if (e.detail > 0) e.target.closest?.('button')?.blur(); }, true);
/** Клавиши по месту на клавиатуре (KeyP), поэтому работают и в русской раскладке. Первым отвечает самый вложенный экран: он рисуется после родителя, поэтому порядок берём по первому показу. */
export function useKeys(map) { const r = useRef(null); if (!r.current) r.n = ++order; r.current = map; useEffect(() => { stack.push(r); stack.sort((a, b) => a.n - b.n); return () => { stack.splice(stack.indexOf(r), 1); }; }, []); }

export const Kbd = ({ children }) => <kbd aria-hidden="true">{children}</kbd>;
export const Msg = ({ kind = 'err', children }) => <div className={`msg ${kind}`} role={kind === 'err' ? 'alert' : 'status'}>{children}</div>;
export const Bar = ({ value, label }) => <div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${Math.min(100, value * 100)}%` }} /></div>;
export const plural = (n, one, few, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many}`;

export function useLoad(url, deps = []) {
  const [s, set] = useState({ data: null, error: '' });
  const load = useCallback(() => { let on = true; api(url).then((data) => on && set({ data, error: '' }), (e) => on && set({ data: null, error: e.message })); return () => { on = false; }; }, [url, ...deps]);
  useEffect(() => { set({ data: null, error: '' }); return load(); }, [load]);
  return { ...s, reload: load, set: (data) => set({ data, error: '' }) };
}
export const Loading = ({ error }) => (error ? <Msg>{error}</Msg> : <p className="soft">Загружаю…</p>);

export function Speaker({ audio, label = 'Прослушать', big, rate, kbd }) {
  const { settings } = useApp(), [on, setOn] = useState(false), [bad, setBad] = useState(false);
  if (!audio) return null;
  const go = async (e) => { e?.stopPropagation(); setOn(true); setBad((await play(audio, { rate: rate ?? settings.speed })) === 'error'); setOn(false); };
  return <button className={`spk ${big ? 'big' : ''} ${on ? 'on' : ''}`} onClick={go} aria-label={label} title={bad ? 'Звук не открылся' : label}><svg viewBox="0 0 24 24" aria-hidden="true">{bad ? <path d="M5 5l14 14M19 5L5 19" /> : <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" className="fill" /><path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11" /></>}</svg>{kbd && <Kbd>{kbd}</Kbd>}</button>;
}

/** Фраза с учётом переключателей. Клик по слову открывает карточку. */
export function Phrase({ x, size = 'm', marks, show, plain, blank }) {
  const { settings, openWord } = useApp();
  return <Script text={x.text} tokens={x.tokens} size={size} marks={marks} blank={blank} show={{ ...settings.show, ...show }} onWord={plain ? null : (t) => openWord(t, x)} />;
}

export function Toggles({ only }) {
  const { settings, setSettings } = useApp(), list = toggles.filter((t) => !only || only.includes(t.key));
  const flip = (k) => setSettings({ show: { ...settings.show, [k]: !settings.show[k] } }), speed = () => setSettings({ speed: settings.speed === 1 ? 0.75 : 1 });
  useKeys({ ...Object.fromEntries(list.map((t) => [t.code, () => flip(t.key)])), KeyS: speed });
  return <div className="toggles" role="group" aria-label="Что показывать">{list.map((t) => <button key={t.key} aria-pressed={!!settings.show[t.key]} onClick={() => flip(t.key)}>{t.label}<Kbd>{t.code.slice(3)}</Kbd></button>)}
    <button aria-pressed={settings.speed !== 1} onClick={speed} title="Скорость звука">{settings.speed === 1 ? 'Скорость 1,0' : 'Скорость 0,75'}<Kbd>S</Kbd></button></div>;
}

export function AddButton({ kind, id }) {
  const [state, set] = useState(null);
  useEffect(() => { let on = true; api(`/items/${kind}/${encodeURIComponent(id)}`).then((r) => on && set(r.saved ? 'in' : 'out'), () => on && set('out')); return () => { on = false; }; }, [kind, id]);
  const go = async () => { try { if (state === 'in') { await api(`/items/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' }); set('out'); } else { await api('/items', { body: { kind, ref: id } }); set('in'); } } catch (e) { set('bad'); } };
  useKeys({ KeyV: go });
  return <button className={state === 'in' ? 'added' : 'main'} disabled={!state} onClick={go}>{state === 'in' ? '✓ В повторении, убрать' : state === 'bad' ? 'Не получилось, ещё раз' : 'В повторение'}<Kbd>V</Kbd></button>;
}

export function WordCard({ token, from, close }) {
  const { data, error } = useLoad(`/word/${encodeURIComponent(token.w)}`), ref = useRef(null), w = data || { ...token, text: token.w, tokens: [token] };
  useEffect(() => { const back = document.activeElement; ref.current?.focus(); return () => back?.focus?.(); }, []);
  const say = () => play(w.audio);
  useEffect(() => { if (data?.audio) play(data.audio); }, [data]);
  useKeys({ modal: true, Escape: close, Space: say });
  return <div className="veil" onClick={close}><div className="sheet" role="dialog" aria-modal="true" aria-label={`Слово ${token.w}`} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
    <button className="x" onClick={close} aria-label="Закрыть">×</button>
    <div className="wordhead"><Script text={w.text || w.w} tokens={[{ ...(w.tokens?.[0] || token), ...(w.tokens?.length > 1 ? { py: w.py } : {}) }]} size="xl" show={{ script: true, reading: true, colors: true }} />{w.audio && <Speaker audio={w.audio} big rate={1} label="Прослушать слово" />}</div>
    <p className="mean">{w.ru}</p>{token.ru && w.ru !== token.ru && <p className="soft">Здесь: {token.ru}</p>}
    {token.say && <p className="soft">{soundNote([token])}</p>}
    <p className="tags">{[w.pos, w.level].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>
    {(w.example || from) && <div className="ex"><Phrase x={w.example || from} size="s" plain show={{ script: true, reading: true }} /><Speaker audio={(w.example || from).audio} /><p className="soft">{(w.example || from).ru}</p></div>}
    {error && <p className="soft">Подробностей об этом слове пока нет.</p>}
    {data && <AddButton kind="word" id={data.id} />}
  </div></div>;
}
export { stop, play };
