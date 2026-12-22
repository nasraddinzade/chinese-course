// Воспроизведение и запись. Замедление растягивает готовый звук и сохраняет высоту: тоны остаются тонами.
import { tr } from './i18n.jsx';
const el = new Audio(); el.preservesPitch = true;
let token = 0, stopCb = null;
export const audioUrl = (key) => `/audio/${key}.mp3`;
export function stop() { token++; el.pause(); stopCb?.(); stopCb = null; }
/** Проиграть звук. Ответ: 'ended', 'stopped' или 'error' (файла нет, браузер не разрешил). */
export function play(key, { rate = 1, url } = {}) {
  stop(); if (!key && !url) return Promise.resolve('error');
  el.src = url || audioUrl(key); el.playbackRate = rate; el.defaultPlaybackRate = rate;
  return new Promise((res) => { const fin = (r) => { stopCb = null; el.onended = el.onerror = null; res(r); }; stopCb = () => fin('stopped'); el.onended = () => fin('ended'); el.onerror = () => fin('error'); el.play().catch((e) => { if (e.name !== 'AbortError') fin('error'); }); });
}
/** Вся сцена подряд. onLine(i) — какая реплика звучит, в конце -1. */
export async function playAll(keys, { rate = 1, from = 0, gap = 350, onLine } = {}) {
  let r = 'ended';
  for (let i = from; i < keys.length; i++) { onLine?.(i); r = await play(keys[i], { rate }); if (r === 'stopped') break; const mine = token; await new Promise((x) => setTimeout(x, gap / rate)); if (mine !== token) { r = 'stopped'; break; } }
  onLine?.(-1); return r;
}

function wav(chunks, rate) {
  const n = chunks.reduce((a, c) => a + c.length, 0), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44; for (const c of chunks) for (const x of c) { v.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; }
  return buf;
}
export class MicError extends Error {}
/** Проверка без голоса: ?mic=ref подаёт вместо микрофона образец, ?mic=<ключ> — другой звук, ?mic=silence — тишину, ?mic=deny — отказ. Такие записи не сохраняются. */
export const FAKE = new URLSearchParams(location.search).get('mic');
/** Обработка браузером выключена: шумоподавление и авто-громкость искажают высоту голоса. */
export async function record({ onLevel, refKey }) {
  const ctx = new AudioContext({ sampleRate: 16000 }); let src, stream, ended = null;
  try {
    if (FAKE === 'deny') throw Object.assign(new Error('deny'), { name: 'NotAllowedError' });
    if (FAKE) { src = ctx.createBufferSource(); src.buffer = FAKE === 'silence' ? ctx.createBuffer(1, 32000, 16000) : await ctx.decodeAudioData(await (await fetch(audioUrl(FAKE === 'ref' ? refKey : FAKE))).arrayBuffer()); ended = new Promise((r) => { src.onended = r; }); } else {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no'), { name: 'NotFoundError' });
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); src = ctx.createMediaStreamSource(stream);
    }
  } catch (e) {
    ctx.close();
    throw new MicError({ NotAllowedError: tr('Браузер не дал доступ к микрофону. Нажмите на значок слева от адреса страницы, разрешите микрофон и попробуйте снова.'), NotFoundError: tr('Микрофон не найден. Подключите его и попробуйте снова.'), NotReadableError: tr('Микрофон занят другой программой. Закройте её и попробуйте снова.') }[e.name] || tr('Микрофон недоступен: {why}', { why: e.message }));
  }
  const chunks = [], proc = ctx.createScriptProcessor(1024, 1, 1);
  proc.onaudioprocess = (e) => { const d = new Float32Array(e.inputBuffer.getChannelData(0)); chunks.push(d); onLevel?.(Math.sqrt(d.reduce((a, b) => a + b * b, 0) / d.length)); };
  src.connect(proc); proc.connect(ctx.destination); src.start?.();
  return { ended, stop() { src.disconnect(); proc.disconnect(); stream?.getTracks().forEach((t) => t.stop()); ctx.close(); return wav(chunks, 16000); } };
}
