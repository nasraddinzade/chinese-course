// Вводная часть для человека, который видит китайский впервые. Сначала объяснение и звук, потом вопросы.
import { tr, trx, getLang } from '@ui/i18n.jsx';
import { useState } from 'react';
import { Contour, Script, toggles } from './web.jsx';
import { Kbd, Speaker, useKeys } from '@ui/ui.jsx';
import { DrillCard } from '@ui/steps/Drill.jsx';
import { Recorder } from '@ui/Recorder.jsx';
import { play, playAll } from '@ui/audio.js';
import { api } from '@ui/api.js';

const SHOW = { script: 'known', reading: true, colors: true };
const Word = ({ x, size = 'l' }) => <span className="iword"><Script text={x.text || x.w} tokens={x.tokens} size={size} show={SHOW} /><Speaker audio={x.audio} rate={1} label={tr('Послушать: {w}', { w: x.ru || x.py })} />{x.ru && <span className="soft">{x.ru}</span>}</span>;

/** Четыре тона карточками. Нужны и в объяснении, и как подсказка в тренировке. */
export function ToneCards({ tones, keys }) {
  return <ul className="tones4">{tones.map((t) => <li key={t.t}><button type="button" onClick={() => play(t.audio)} aria-label={tr('Послушать: {w}', { w: t.name })}><Contour tones={[t.t]} label="" /><b className="py">{t.py}</b>{keys && <Kbd>{t.t}</Kbd>}</button><h3>{t.name}: {t.short}</h3><p>{t.how}</p></li>)}</ul>;
}

const What = ({ d }) => <><h2>{tr('С самого начала')}</h2>
  <p>{tr('Китайское слово на экране состоит из трёх частей:')}</p>
  <div className="center"><Script text={d.word.text} tokens={d.word.tokens} size="xl" show={{ script: true, reading: true }} /> <Speaker audio={d.word.audio} big rate={1} kbd={tr('пробел')} label={tr('Послушать слово')} /></div>
  <ul className="plain"><li>{trx('{b} внизу: так пишут китайцы. Один знак — один слог. Учить их сразу не надо: по пять знаков за занятие, с картинками и рисованием. Пока знак не выучен, в курсе стоит пиньинь.', { b: <b>{tr('Иероглиф')}</b> })}</li><li>{trx('{b} сверху: тот же слог латиницей. Это подсказка, как прочитать. Китайцы набирают им текст в телефоне.', { b: <b>{tr('Пиньинь')}</b> })}</li><li>{trx('{b}: тон. Это главная новость для нас, о нём следующий экран.', { b: <b>{tr('Значок над буквой')}</b> })}</li></ul>
  <p>{tr('Это слово значит «{w}». Нажмите на динамик и послушайте.', { w: d.word.ru })}</p></>;

const Tones = ({ d }) => <><h2>{tr('Тон — это мелодия слога')}</h2>
  <p>{trx('В русском голосом мы выражаем настроение: «Да?» и «Да!» — одно слово. В китайском мелодия меняет {b}. Слог ma с разной мелодией — четыре разных слова. Послушайте все, нажимая на карточки. Значок над буквой рисует, куда идёт голос.', { b: <b>{tr('само слово')}</b> })}</p>
  <ToneCards tones={d.tones} keys />
  <p className="soft">{d.tones.map((t) => `${t.py} — ${t.word.ru}`).join(', ')}.</p>
  <h3>{tr('И ещё лёгкий слог')}</h3><p>{d.light.how}</p><div className="row">{d.light.words.map((w) => <Word key={w.w} x={w} />)}</div></>;

const Why = ({ d }) => <><h2>{tr('Почему это важно')}</h2><p>{tr('Эти два слова отличаются только тоном. Послушайте по очереди:')}</p>
  <div className="versus">{d.pair.map((w, i) => <div key={w.w}><Script text={w.w} tokens={w.tokens} size="xl" show={SHOW} /><p className="mean">{w.ru}</p><Speaker audio={w.audio} big rate={1} kbd={i + 1} label={tr('Послушать: {w}', { w: w.ru })} /></div>)}</div>
  <p>{tr('Не пугайтесь: в целой фразе вас обычно поймут и с неточным тоном, помогает смысл. Но слышать разницу надо учиться сразу, потом переучиваться труднее.')}</p><p>{tr('Дальше три коротких круга на слух: сначала по два варианта.')}</p></>;

function Round({ r, tones, onEnd }) {
  const [q, setQ] = useState(r.cards), [n, setN] = useState({ i: 0, ok: 0 }), [help, setHelp] = useState(false), c = q[n.i], end = !c;
  useKeys(end ? { Enter: onEnd } : {});
  const next = (ok) => { if (r.tones.length === 4) api('/answer', { body: { kind: 'drill', ref: c.ref, ok } }).catch(() => {}); if (!ok && !c.again) setQ([...q, { ...c, again: true }]); setN({ i: n.i + 1, ok: n.ok + (ok && !c.again ? 1 : 0) }); };
  if (end) return <><h2>{r.title}</h2><p className="lead">{tr('С первого раза верно: {n} из {all}.', { n: n.ok, all: r.cards.length })}</p><p>{n.ok >= r.cards.length * 0.7 ? tr('Отлично, слух уже цепляется за мелодию.') : tr('Для первого дня это нормально. Можно пройти круг ещё раз или идти дальше: эта тренировка вернётся в каждом занятии.')}</p><div className="row"><button onClick={() => { setQ(r.cards); setN({ i: 0, ok: 0 }); }}>{tr('Ещё круг')}</button><button className="main" onClick={onEnd}>{tr('Дальше')}<Kbd>Enter</Kbd></button></div></>;
  return <><h2>{r.title}</h2><p>{r.lead}</p><p className="soft">{tr('{n} из {all}', { n: n.i + 1, all: q.length })}{c.again ? `. ${tr('Ещё раз то, где была ошибка')}` : ''}</p><DrillCard key={n.i} c={c} onDone={next} /><p><button className="link" onClick={() => setHelp(!help)} aria-expanded={help}>{help ? tr('Спрятать подсказку') : tr('Напомнить, как звучат тоны')}</button></p>{help && <ToneCards tones={tones.filter((t) => r.tones.includes(t.t))} />}</>;
}

function Say({ d }) {
  const [t, setT] = useState(d.tones[0]), [busy, setBusy] = useState(false); useKeys({ Space: () => !busy && play(t.audio) });
  return <><h2>{tr('Попробуйте сами')}</h2><p>{tr('Послушайте диктора, повторите и посмотрите на две линии: ваша мелодия и мелодия диктора. Совпадать точно не нужно, важна форма. Микрофона нет — просто повторяйте вслух.')}</p>
    <div className="seg" role="group" aria-label={tr('Тон')}>{d.tones.map((x) => <button key={x.t} disabled={busy} aria-pressed={x.t === t.t} onClick={() => { setT(x); play(x.audio); }}><span className="py">{x.py}</span> {x.short}</button>)}</div>
    <p>{t.how}</p><div className="row"><button disabled={busy} onClick={() => play(t.audio)}>{tr('Послушать')}<Kbd>{tr('пробел')}</Kbd></button></div><Recorder key={t.t} audio={t.audio} onState={(x) => setBusy(x !== 'idle')} /></>;
}

const Letters = ({ d }) => <><h2>{tr('Как читать пиньинь')}</h2><p>{tr('Большинство букв читаются как ожидаешь: m, n, l, f, a, o. Ниже только те, что обманывают. Запоминать сейчас не нужно: послушайте по разу. Таблица останется в разделе «Тоны».')}</p>
  {d.letters.map((g) => <div key={g.title}><h3>{g.title}</h3><p className="soft">{g.note}</p><table className="wordlist letters"><tbody>{g.rows.map((r) => <tr key={r.l}><td><b className="py">{r.l}</b></td><td>{r.like}</td><td><Speaker audio={r.ex.audio} rate={1} label={tr('Послушать: {w}', { w: r.ex.py })} /></td><td><span className="py">{r.ex.py}</span>{r.ex.ru && <span className="soft"> {r.ex.ru}</span>}</td></tr>)}</tbody></table></div>)}</>;

const Screen = ({ d }) => <><h2>{tr('Как это выглядит в уроке')}</h2>
  <div className="center"><Script text={d.sample.text} tokens={d.sample.tokens} size="xl" show={SHOW} /> <Speaker audio={d.sample.audio} big rate={1} kbd={tr('пробел')} label={tr('Послушать')} /></div><p>{tr('«{w}»', { w: d.sample.ru })}</p>
  <ul className="plain"><li className="tonekey">{trx('{b} показывает тон, который звучит: {t1} первый, {t2} второй, {t3} третий, {t4} четвёртый, серый — лёгкий.', { b: <b>{tr('Цвет')}</b>, t1: <Contour tones={[1]} />, t2: <Contour tones={[2]} />, t3: <Contour tones={[3]} />, t4: <Contour tones={[4]} /> })}</li>
    <li>{trx('{b}: пишется одно, звучит другое. Два третьих тона подряд неудобно произнести, поэтому первый превращается во второй: пишут nǐ hǎo, говорят ní hǎo. Помнить правило не нужно, программа подскажет.', { b: <b>{tr('Точки под пиньинем')}</b> })}</li>
    <li>{trx('{b} прячут и показывают лишнее: {list}.', { b: <b>{tr('Кнопки вверху урока')}</b>, list: toggles.map((t) => `${t.label.toLocaleLowerCase(getLang())} (${t.code.slice(3)})`).join(', ') })}</li><li>{trx('{b} в диалоге, и откроется карточка с переводом и звуком.', { b: <b>{tr('Нажмите на любое слово')}</b> })}</li></ul>
  <p>{tr('Этого хватит. Дальше первый разговор: сначала просто послушаете, потом разберём по словам.')}</p></>;

/** Страницы по порядку. Вопросы идут только после объяснения. */
export default function Intro({ data: d, state, save, done, last = tr('К первому диалогу') }) {
  const pages = [What, Tones, Why, ...d.rounds.map((r) => ({ r })), Say, Letters, Screen], [at, setAt] = useState(Math.min(state.pos || 0, pages.length - 1)), P = pages[at], end = at === pages.length - 1;
  const go = (i) => { if (i < 0) return; scrollTo(0, 0); if (i >= pages.length) return done({ pos: at }); setAt(i); save({ pos: i }); };
  const space = { [0]: d.word.audio, [pages.length - 1]: d.sample.audio }[at];
  useKeys({ ...(P.r ? {} : { Enter: () => go(at + 1), ArrowRight: () => go(at + 1) }), ArrowLeft: () => go(at - 1), ...(space ? { Space: () => play(space) } : {}), ...(P === Tones ? { KeyA: () => playAll(d.tones.map((t) => t.audio)), ...Object.fromEntries(d.tones.map((t) => [`Digit${t.t}`, () => play(t.audio)])) } : {}), ...(P === Why ? { Digit1: () => play(d.pair[0].audio), Digit2: () => play(d.pair[1].audio) } : {}) });
  return <section className="intro"><p className="soft">{tr('Введение, {n} из {all}', { n: at + 1, all: pages.length })}</p>
    {P.r ? <Round key={at} r={P.r} tones={d.tones} onEnd={() => go(at + 1)} /> : <P d={d} />}
    <div className="row between foot">{at > 0 ? <button onClick={() => go(at - 1)}>{tr('Назад')}<Kbd>←</Kbd></button> : <span />}{!P.r ? <button className="main" onClick={() => go(at + 1)}>{end ? last : tr('Дальше')}<Kbd>Enter</Kbd></button> : <button className="link" onClick={() => go(at + 1)}>{tr('Пропустить этот круг')}</button>}</div></section>;
}
