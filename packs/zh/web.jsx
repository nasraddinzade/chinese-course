// Китайский пакет, часть для браузера: как выглядит фраза, что можно переключать, как показать разбор голоса.
import { tr, trx } from '@ui/i18n.jsx';
import { useState } from 'react';
import './web.css';

export const toggles = [{ key: 'glyphs', label: tr('Все иероглифы'), code: 'KeyH' }, { key: 'reading', label: tr('Пиньинь'), code: 'KeyP' }, { key: 'translation', label: tr('Перевод'), code: 'KeyT' }, { key: 'colors', label: tr('Цвета тонов'), code: 'KeyC' }];
export const typing = { label: tr('Напишите пиньинем'), hint: tr('Можно без тонов (nihao), с цифрами (ni3 hao3) или со знаками. Вместо ü пишите v.'), placeholder: 'ni hao' };
export const drills = { title: tr('Тоны'), reminder: tr('1 ровно, 2 вверх, 3 низко, 4 резко вниз.'), explain: { path: '/tones/intro', label: tr('Объяснение тонов и пиньиня') }, lead: tr('Китайское слово узнают не только по звукам, но и по мелодии. Здесь вы учитесь её слышать и повторять.'), sets: [{ id: 'single', title: tr('Четыре тона'), note: tr('Один слог, четыре мелодии') }, { id: 'pair', title: tr('Пары тонов'), note: tr('Настоящие слова из двух слогов') }, { id: 'minimal', title: tr('Похожие слова'), note: tr('Отличаются только тоном: купить и продать') }] };
export const signs = { title: tr('Иероглифы'), lead: tr('По пять знаков за занятие: смотрите, из чего знак сложен, обводите, узнаёте среди похожих и рисуете по памяти. Выученные знаки начинают появляться в текстах вместо пиньиня.'), after: tr('Завтра они придут в повторении. С этого дня в текстах курса они стоят иероглифами, а остальное пиньинем.') };
export const credits = tr('Слоги начитал Chen Wang, слова Yue Tan (проект audio-cmn, CC BY-SA 4.0). Порядок черт иероглифов: Hanzi Writer (данные Arphic Public License), состав знаков: Make Me a Hanzi (LGPL). Фразы читает Kokoro-82M v1.1-zh (Apache 2.0). Вас слушают SenseVoice-Small и модель WeNetSpeech, высоту голоса измеряет Praat.');
/** Почему слово звучит не так, как записано. Показывает карточка слова. */
export const soundNote = (tokens) => { const t = (tokens || []).find((x) => x.say); return t ? trx('Пишется {a}, а звучит {b}: соседние тоны меняют друг друга. Цвет показывает, как звучит.', { a: <b className="py">{t.syl.map((s) => s.py).join(' ')}</b>, b: <b className="py">{t.say.map((s) => s.py).join(' ')}</b> }) : null; };

const LINES = { 1: 'M3 5H21', 2: 'M4 15L20 4', 3: 'M3 7L10 16L21 5', 4: 'M4 4L20 16', 5: 'M11 10H13' };
/** Мелодия слога чертой: ровная, вверх, вниз-вверх, вниз. */
export const Contour = ({ tones, label }) => <span className="contours" role="img" aria-label={label || tr('Тоны: {list}', { list: tones.join(', ') })}>{tones.map((t, i) => <svg key={i} viewBox="0 0 24 20" className={`c${t}`}><path d={LINES[t]} /></svg>)}</span>;
export const Mark = () => <span className="brandmark"><Contour tones={[1, 2, 3, 4]} label="" /></span>;

let known = new Set();
/** Какие знаки ученик уже выучил. Они показываются иероглифом, остальное пиньинем: текст «прорастает» постепенно. */
export const setKnownSigns = (list) => { known = new Set(list); };
const canRead = (w) => { const h = w.match(/\p{Script=Han}/gu); return !!h && h.every((c) => known.has(c)); };
/** Пояснение с китайскими словами внутри: сервер пометил их ⟦слово|чтение⟧. Невыученное показываем чтением, сам знак виден при наведении. */
export function mixed(s) {
  if (typeof s !== 'string' || !s.includes('⟦')) return s;
  return s.split(/(⟦[^⟧]*⟧)/).filter(Boolean).map((x, i, a) => { const m = /^⟦([^|]*)\|(.*)⟧$/.exec(x); return m ? <span key={i} className="inl py" title={m[1]}>{canRead(m[1]) ? <><b className="zh">{m[1]}</b> {m[2]}</> : m[2]}{a[i + 1]?.startsWith('⟦') ? ' ' : ''}</span> : x; });
}
export const plainText = (s) => String(s ?? '').replace(/⟦[^|⟧]*\|([^⟧]*)⟧/g, '$1 ').replace(/ +(?=[\s»”.,!?;:)]|$)/g, '');

/** Имена и города в пиньине пишутся с большой буквы. */
const name = (t) => !!t.py && t.py[0] !== t.py[0].toLowerCase();
const WEST = { '，': ',', '。': '.', '？': '?', '！': '!', '、': ',', '；': ';', '：': ':', '（': '(', '）': ')', '“': '“', '”': '”' }, west = (s) => s.replace(/……/g, '…').replace(/[，。？！、；：（）]/g, (c) => WEST[c]);
/** Фраза. show: { script, reading, colors }; marks — подстроки, которые надо подчеркнуть; blank — чем закрыт пропуск ___. */
export function Script({ text = '', tokens, size = 'm', show = {}, marks = [], onWord, blank }) {
  const parts = []; let at = 0;
  for (const t of tokens || []) { const i = text.indexOf(t.w, at); if (i < 0) continue; if (i > at) parts.push({ raw: text.slice(at, i), from: at }); parts.push({ t, from: i }); at = i + t.w.length; }
  if (at < text.length) parts.push({ raw: text.slice(at), from: at });
  const on = marks.flatMap((m) => { const i = m ? text.indexOf(m) : -1; return i < 0 ? [] : [[i, i + m.length]]; }), lit = (a, n) => on.some(([x, y]) => a < y && a + n > x);
  const glyph = (w) => show.script === true || (show.script === 'known' && canRead(w));
  return <span className={`zh ${size} ${show.colors ? 'colors' : ''} ${show.reading ? 'withpy' : ''}`} lang="zh-CN">{parts.map((p, i) => {
    // После пиньиня китайская запятая висит в воздухе: ставим обычную
    const near = parts[i - 1]?.t || parts[i + 1]?.t, lat = near?.syl?.length > 0 && !glyph(near.w);
    if (p.raw !== undefined) return <span key={i} className={`punct ${lat ? 'latin' : ''} ${lit(p.from, p.raw.length) ? 'lit' : ''}`}>{p.raw.split('___').map((r, k) => <span key={k}>{k > 0 && <span className={`gap ${blank ? 'filled' : ''}`}>{blank || '　　'}</span>}{lat ? west(r) : r}</span>)}</span>;
    const { t } = p, syl = t.syl || [], said = t.say || syl, chars = [...t.w], split = chars.length === syl.length;
    const sign = glyph(t.w) || !syl.length, hidden = !sign && !show.reading;
    const body = <>{show.reading && <span className="py">{syl.length ? syl.map((s, k) => <i key={k} className={`t${said[k]?.t ?? s.t}`}>{k || !name(t) ? s.py : s.py[0].toUpperCase() + s.py.slice(1)}</i>) : t.py || ' '}</span>}
      {sign && !hidden && <span className="ch">{split ? chars.map((c, k) => <i key={k} className={`t${said[k]?.t ?? syl[k].t}`}>{c}</i>) : syl.length ? <i className={`t${syl[0].t}`}>{t.w}</i> : t.w}</span>}
      {hidden && <span className="ch veilch" aria-label={tr('Слово скрыто')}>{'●'.repeat(Math.max(1, chars.length))}</span>}</>;
    const cls = `tok ${sign ? '' : 'latin'} ${lit(p.from, t.w.length) ? 'lit' : ''} ${t.say ? 'shift' : ''}`;
    return onWord ? <button key={i} type="button" className={cls} onClick={(e) => { e.stopPropagation(); onWord(t); }} aria-label={hidden ? tr('Скрытое слово, открыть') : t.w}>{body}</button> : <span key={i} className={cls}>{body}</span>;
  })}</span>;
}

/** Варианты в тренажёре: тон рисуется чертой. */
export const DrillOption = ({ o, big }) => <span className={`dopt ${big ? 'big' : ''}`}>{o.tones && <Contour tones={o.tones} />}<b className={o.tones ? 'py' : 'zh m'} lang="zh-CN">{o.label}</b>{o.sub && <span className="py sub">{o.sub}</span>}{o.note && <span className="soft">{mixed(o.note)}</span>}</span>;

// ---- Разбор голоса: своя мелодия поверх диктора ----
const W = 900, H = 230, L = 8, B = 34, T = 10, NAME = { 1: tr('ровный первый'), 2: tr('восходящий второй'), 3: tr('низкий третий'), 4: tr('падающий четвёртый'), 5: tr('лёгкий') };
const SIGNS = { a: 'āáǎàa', e: 'ēéěèe', i: 'īíǐìi', o: 'ōóǒòo', u: 'ūúǔùu', v: 'ǖǘǚǜü' };
const mark = (s) => { const t = Number(s.slice(-1)), b = s.slice(0, -1), ae = b.search(/[ae]/), at = ae >= 0 ? ae : b.includes('ou') ? b.indexOf('o') : Math.max(...[...'iouv'].map((c) => b.lastIndexOf(c))); return at < 0 ? b : (b.slice(0, at) + SIGNS[b[at]][t - 1] + b.slice(at + 1)).replace(/v/g, 'ü'); };
const y = (v) => T + (H - T - B) * (1 - (Math.max(-1, Math.min(1, v)) + 1) / 2);
const draw = (line, len) => { let d = '', last = -1; for (const [t, v] of line) { d += `${t - last > 0.05 ? 'M' : 'L'}${(L + ((W - 2 * L) * t) / len).toFixed(1)} ${y(v).toFixed(1)}`; last = t; } return d; };
/** Запись ученика растягивается по слогам диктора: слог стоит под слогом. */
const warp = (r) => { const a = [0, ...r.me_spans.flat(), r.me_len], b = [0, ...r.ref_spans.flat(), r.ref_len]; return r.me_line.map(([t, v]) => { let k = 0; while (k < a.length - 2 && t > a[k + 1]) k++; const q = a[k + 1] > a[k] ? (t - a[k]) / (a[k + 1] - a[k]) : 0; return [b[k] + q * (b[k + 1] - b[k]), v]; }); };

export function VoiceFeedback({ r }) {
  const [open, setOpen] = useState(null), spoken = r.syls, missed = spoken.filter((s) => !s.ok), wrong = spoken.filter((s) => s.ok && s.verdict === 'wrong');
  const X = (t) => L + ((W - 2 * L) * t) / r.ref_len; let n = -1;
  return <div className="voice">
    {r.single ? <p className={spoken[0].verdict === 'ok' ? 'good' : 'warn'}><b>{{ ok: tr('Мелодия похожа.'), wrong: tr('Мелодия другая.'), unsure: tr('Не уверен.') }[spoken[0].verdict]}</b> {tr('Сравните свою линию с диктором.')}</p> : <p className={r.accept ? 'good' : 'warn'}><b>{r.accept ? missed.length ? tr('Вас поняли, но не всё расслышали.') : tr('Вас поняли.') : tr('Пока не разобрать.')}</b> {r.heard ? trx('Услышано: {a}', { a: <span className="zh s" lang="zh-CN">{r.heard}</span> }) : tr('Слов не услышано.')}</p>}
    <div className="legend"><span><i className="me" />{tr('вы')}</span><span><i className="ref" />{tr('диктор')}</span></div>
    <svg className="curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('Мелодия: вы и диктор')}>
      {[[tr('выше'), 0.5], [tr('середина голоса'), 0], [tr('ниже'), -0.5]].map(([name, v]) => <g key={v}><line x1={L} x2={W - L} y1={y(v)} y2={y(v)} className="grid" /><text x={L + 2} y={y(v) - 5}>{name}</text></g>)}
      {r.all.map((s, i) => { const [a, b] = r.ref_spans[i], judged = /\d$/.test(s), q = judged ? spoken[++n] : null; return <g key={i}>{i > 0 && <line x1={X(a)} x2={X(a)} y1={T} y2={H - B} className="grid" />}<text x={(X(a) + X(b)) / 2} y={H - 9} textAnchor="middle" className={`syl ${q && !q.ok ? 'miss' : ''}`}>{judged ? mark(s) : s}</text></g>; })}
      <path d={draw(r.ref_line, r.ref_len)} className="ref" /><path d={draw(warp(r), r.ref_len)} className="me" /></svg>
    <ul className="syls">{spoken.map((s, i) => <li key={i} className={!s.ok ? 'miss' : s.verdict}><button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}><b className="py">{mark(s.syl)}</b> {!s.ok ? tr('не расслышан') : s.verdict === 'ok' ? '✓' : s.verdict === 'wrong' ? tr('✗ тон') : tr('? тон')}</button></li>)}</ul>
    {open !== null && <p className="soft">{!spoken[open].ok ? tr('Слог {s} не услышала ни одна из двух моделей. Послушайте его ещё раз и скажите чётче.', { s: mark(spoken[open].syl) }) : spoken[open].verdict === 'ok' ? tr('Нужный тон: {a}. Он и слышен.', { a: NAME[spoken[open].want] }) : `${spoken[open].heard && spoken[open].heard !== spoken[open].want ? tr('Нужный тон: {a}. Больше похоже на другой: {b}.', { a: NAME[spoken[open].want], b: NAME[spoken[open].heard] }) : tr('Нужный тон: {a}. Он слышен нечётко.', { a: NAME[spoken[open].want] })} ${spoken[open].verdict === 'unsure' ? tr('Программа не уверена: сравните кривые сами.') : tr('Так услышали оба способа проверки.')}`}</p>}
    {open === null && wrong.length > 0 && <p className="soft">{tr('Обратите внимание: {list}. Мелодия ушла в сторону. Очки за тон не снимаются.', { list: wrong.map((s) => mark(s.syl)).join(', ') })}</p>}
    {!r.calibrated && <p className="soft">{tr('Программа ещё привыкает к вашему голосу: записей {n} из 4. До этого неверные тоны она не называет.', { n: r.recordings })}</p>}
  </div>;
}
