// Иероглиф по чертам: показ, обводка, рисование по памяти. Черты: пакет hanzi-writer-data.
import { tr } from '@ui/i18n.jsx';
import { useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { api } from '@ui/api.js';

const cache = new Map(), load = (c) => { if (!cache.has(c)) { const p = api(`/strokes/${encodeURIComponent(c)}`); p.catch(() => cache.delete(c)); cache.set(c, p); } return cache.get(c); };
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const Grid = () => <svg className="ricegrid" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0V100M0 50H100M0 0L100 100M100 0L0 100" /></svg>;

/** mode: show — черты появляются по очереди; trace — обвести по бледному образцу; draw — нарисовать по памяти. again — номер повтора показа. */
export function Strokes({ c, mode = 'show', size = 240, again = 0, onDone }) {
  const box = useRef(null), w = useRef(null), fin = useRef(onDone), [bad, setBad] = useState(''); fin.current = onDone;
  useEffect(() => {
    let on = true; setBad(''); const el = box.current; el.textContent = '';
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const x = w.current = HanziWriter.create(el, c, { width: size, height: size, padding: size * 0.06, showOutline: mode !== 'draw', showCharacter: false, strokeAnimationSpeed: 1.3, delayBetweenStrokes: 220, strokeColor: css('--ink'), outlineColor: css('--line-strong'), highlightColor: css('--accent'), drawingColor: css('--accent'), drawingWidth: size * 0.05,
      charDataLoader: (ch, ok, fail) => load(ch).then(ok, fail), onLoadCharDataError: () => on && setBad(tr('Черты этого знака не загрузились.')) });
    if (mode === 'show') { if (calm) x.showCharacter(); else x.animateCharacter(); }
    // Подсказываем нужную черту после первой ошибки при обводке и после второй при рисовании по памяти
    else x.quiz({ showHintAfterMisses: mode === 'trace' ? 1 : 2, leniency: 1.3, highlightOnComplete: true, onComplete: (r) => on && fin.current?.(r.totalMistakes) });
    return () => { on = false; try { x.cancelQuiz(); } catch { /* знак не успел загрузиться */ } el.textContent = ''; };
  }, [c, mode, size, again]);
  return <div className={`strokes ${mode}`} style={{ width: size, height: size }}><Grid /><div ref={box} role="img" aria-label={mode === 'show' ? tr('Как пишется знак') : tr('Поле для рисования: ведите мышью или пальцем')} />{bad && <p className="soft">{bad}</p>}</div>;
}

/** Знак, в котором подсвечена одна часть. */
export function PartGlyph({ s, at }) {
  const [d, set] = useState(null);
  useEffect(() => { let on = true; load(s.c).then((x) => on && set(x), () => {}); return () => { on = false; }; }, [s.c]);
  return <svg className="partglyph" viewBox="0 0 1024 1024" aria-hidden="true">{d && <g transform="scale(1,-1) translate(0,-900)">{d.strokes.map((p, i) => <path key={i} d={p} className={s.split[i] === at ? 'on' : ''} />)}</g>}</svg>;
}
