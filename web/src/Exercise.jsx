// Одно упражнение любого типа. onDone(ok) вызывается один раз, когда ученик идёт дальше.
import { tr, trx } from './i18n.jsx';
import { useEffect, useMemo, useState } from 'react';
import { Kbd, Phrase, Speaker, useKeys, mixed } from './ui.jsx';
import { play } from './audio.js';

const isZh = (s) => /\p{Script=Han}/u.test(s);
/** Строка упражнения: иероглифы с разметкой из rich или обычный текст. */
export const T = ({ s, rich, size = 'm', blank }) => (isZh(s) && !s.includes('⟦') ? <Phrase x={{ text: s, tokens: rich?.[s] }} size={size} plain blank={blank} show={{ script: true }} /> : <span>{mixed(s)}</span>);
const norm = (s) => String(s).replace(/[^\p{L}\p{N}]/gu, '');

export function Exercise({ e, onDone, onAnswer }) {
  const [res, setRes] = useState(null); // { ok, chosen }
  const answer = (ok, chosen) => { if (res) return; setRes({ ok, chosen }); onAnswer?.(ok); };
  const next = () => res && onDone(res.ok);
  useKeys({ Enter: next, ArrowRight: next, Space: () => e.say?.audio && play(e.say.audio) });
  useEffect(() => { if (e.say?.audio) play(e.say.audio); }, [e]);
  const Body = { order: Order, match: Match, translate: Translate }[e.type] || Options;
  return <div className="exercise">
    <Body e={e} res={res} answer={answer} />
    <div className="verdict" aria-live="polite">{res && <><p className={res.ok ? 'good' : 'bad'}><b>{res.ok ? tr('Верно.') : tr('Неверно.')}</b> {!res.ok && e.type !== 'match' && trx('Правильно: {a}', { a: <T s={e.answer} rich={e.rich} size="s" /> })}</p>{e.why && <p className="soft">{mixed(e.why)}</p>}{e.say?.ru && <p className="soft">{trx('Прозвучало: {a}', { a: <><Phrase x={e.say} size="s" show={{ script: true, reading: true }} /> {mixed(e.say.ru)}</> })}</p>}
      <button className="main" onClick={next}>{tr('Дальше')}<Kbd>Enter</Kbd></button></>}</div>
  </div>;
}

function Options({ e, res, answer }) {
  const opts = useMemo(() => e.options.map((o) => (typeof o === 'string' ? { text: o } : o)), [e]);
  const pick = (i) => opts[i] && answer(opts[i].text === e.answer, opts[i].text);
  useKeys(Object.fromEntries(opts.map((_, i) => [`Digit${i + 1}`, () => pick(i)])));
  return <>
    {e.situation && <p className="situation">{mixed(e.situation)}</p>}
    {e.say && <div className="say"><Speaker audio={e.say.audio} big kbd={tr('пробел')} label={tr('Послушать ещё раз')} />{e.type === 'react' && <span>{tr('Вам говорят. Что ответите?')}</span>}</div>}
    {e.prompt && <p className="prompt">{mixed(e.prompt)}</p>}
    {e.type === 'gap' && <><p><T s={e.text} rich={e.rich} size="l" blank={res && <T s={e.answer} rich={e.rich} size="l" />} /></p>{e.ru && <p className="soft">{mixed(e.ru)}</p>}</>}
    <div className="options">{opts.map((o, i) => <button key={o.text} className={res ? (o.text === e.answer ? 'right' : res.chosen === o.text ? 'wrong' : '') : ''} disabled={!!res} onClick={() => pick(i)}><Kbd>{i + 1}</Kbd><span>{o.tokens ? <Phrase x={o} plain show={{ script: true }} /> : <T s={o.text} rich={e.rich} />}{res && o.ru && <span className="soft"> {mixed(o.ru)}</span>}</span></button>)}</div>
  </>;
}

function Order({ e, res, answer }) {
  const items = useMemo(() => e.items.map((t, i) => ({ t, i })), [e]), [picked, set] = useState([]);
  const take = (i) => !res && set((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i])), left = items.filter((x) => !picked.includes(x.i));
  const check = () => picked.length === items.length && answer(norm(picked.map((i) => items[i].t).join('')) === norm(e.answer));
  useKeys({ Backspace: () => !res && set((p) => p.slice(0, -1)), ...(res ? {} : { Enter: check }), ...Object.fromEntries(items.map((_, i) => [`Digit${i + 1}`, () => !picked.includes(i) && take(i)])) });
  return <>
    <p className="prompt">{tr('Соберите фразу: «{s}»', { s: e.ru })}</p>
    <div className="tray" aria-label={tr('Ваша фраза')}>{picked.length ? picked.map((i) => <button key={i} disabled={!!res} onClick={() => take(i)}><T s={items[i].t} rich={e.rich} /></button>) : <span className="soft">{tr('Нажимайте слова по порядку')}</span>}</div>
    <div className="pieces">{left.map(({ t, i }) => <button key={i} disabled={!!res} onClick={() => take(i)}><Kbd>{i + 1}</Kbd><T s={t} rich={e.rich} /></button>)}</div>
    {!res && <button className="main" disabled={picked.length !== items.length} onClick={check}>{tr('Проверить')}<Kbd>Enter</Kbd></button>}
  </>;
}

function Match({ e, res, answer }) {
  const left = e.pairs, right = useMemo(() => [...e.pairs].sort((a, b) => (a.ru < b.ru ? -1 : 1)), [e]);
  const [zh, setZh] = useState(null), [done, setDone] = useState([]), [miss, setMiss] = useState(null), [errors, setErrors] = useState(0);
  const pick = (ru) => { if (!zh || done.includes(ru)) return; if (left.find((p) => p.zh === zh).ru === ru) { const d = [...done, ru]; setDone(d); setZh(null); setMiss(null); if (d.length === left.length) answer(errors === 0); } else { setMiss(ru); setErrors(errors + 1); } };
  return <>
    <p className="prompt">{tr('Соедините слово и значение: сначала слева, потом справа')}</p>
    <div className="match"><div>{left.map((p) => <button key={p.zh} aria-pressed={zh === p.zh} disabled={done.includes(p.ru)} onClick={() => { setZh(p.zh); setMiss(null); }}><T s={p.zh} rich={e.rich} /></button>)}</div>
      <div>{right.map((p) => <button key={p.ru} className={miss === p.ru ? 'wrong' : ''} disabled={done.includes(p.ru)} onClick={() => pick(p.ru)}>{mixed(p.ru)}</button>)}</div></div>
    {errors > 0 && <p className="soft">{tr('Промахов: {n}', { n: errors })}</p>}
  </>;
}

/** Перевод вслух: набирать иероглифы новичку нечем, поэтому человек говорит, смотрит ответ и сам решает. */
function Translate({ e, res, answer }) {
  const [open, setOpen] = useState(false), show = () => { setOpen(true); if (e.model?.audio) play(e.model.audio); };
  useKeys(res ? {} : open ? { Digit1: () => answer(false), Digit2: () => answer(true), Space: () => play(e.model?.audio) } : { Space: show, Enter: show });
  return <>
    <p className="prompt">{tr('Скажите вслух по-китайски:')}</p><p className="big">{mixed(e.ru)}</p>
    {!open ? <button className="main" onClick={show}>{tr('Показать ответ')}<Kbd>{tr('пробел')}</Kbd></button> : <><div className="row"><Phrase x={e.model || { text: e.answer, tokens: e.rich?.[e.answer] }} size="l" show={{ script: true, reading: true }} /><Speaker audio={e.model?.audio} /></div>
      {e.accept?.length > 0 && <p className="soft">{trx('Можно и так: {a}', { a: e.accept.map((a) => <span key={a}><T s={a} rich={e.rich} size="s" /> </span>) })}</p>}
      {!res && <div className="row"><button onClick={() => answer(false)}>{tr('Сказал иначе')}<Kbd>1</Kbd></button><button className="main" onClick={() => answer(true)}>{tr('Сказал так')}<Kbd>2</Kbd></button></div>}</>}
  </>;
}
