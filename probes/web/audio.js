// Запись микрофона в WAV 16 кГц и воспроизведение. Общая часть страниц проб 0.2 и 0.3.
// Проверка без голоса: адрес страницы с ?fake=1 подаёт вместо микрофона звук диктора (контрольный пример).
export const FAKE = new URLSearchParams(location.search).get('fake');
const DIGITS = { a: 'āáǎàa', e: 'ēéěèe', i: 'īíǐìi', o: 'ōóǒòo', u: 'ūúǔùu', v: 'ǖǘǚǜü' };
/** ni3 → nǐ. Знак ставится на a, e, o из ou, иначе на последнюю гласную. */
export function mark(s) {
  const t = Number(s.slice(-1)), b = s.slice(0, -1);
  const at = b.search(/[ae]/) >= 0 ? b.search(/[ae]/) : b.includes('ou') ? b.indexOf('o') : Math.max(...[...'iouv'].map((c) => b.lastIndexOf(c)));
  return at < 0 ? b : (b.slice(0, at) + DIGITS[b[at]][t - 1] + b.slice(at + 1)).replace(/v/g, 'ü');
}
export const pinyin = (p) => p.split(' ').map(mark).join(' ');
const player = new Audio();
export function play(url) {
  player.src = url; player.currentTime = 0;
  return new Promise((res) => { player.onended = () => res('ended'); player.onerror = () => res('error'); player.play().catch(() => res('error')); });
}
export const stopPlay = () => player.pause();
export function wav16(chunks, rate) {
  const n = chunks.reduce((a, c) => a + c.length, 0), x = new Float32Array(n);
  let k = 0; for (const c of chunks) { x.set(c, k); k += c.length; }
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return buf;
}
/** Обработка звука браузером выключена: шумоподавление и авто-громкость искажают высоту голоса и её края. */
export async function record({ onLevel, onChunk, fakeUrl }) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  let src, stream, ended = null;
  try {
    if (FAKE && fakeUrl) {
      src = ctx.createBufferSource(); src.buffer = await ctx.decodeAudioData(await (await fetch(fakeUrl)).arrayBuffer());
      ended = new Promise((r) => { src.onended = r; });
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      src = ctx.createMediaStreamSource(stream);
    }
  } catch (e) { ctx.close(); throw new Error(e.name === 'NotAllowedError' ? 'Нет доступа к микрофону. Нажмите на значок слева от адреса страницы и разрешите микрофон.' : e.name === 'NotFoundError' ? 'Микрофон не найден. Подключите его и попробуйте снова.' : 'Микрофон недоступен: ' + e.message); }
  const chunks = [], proc = ctx.createScriptProcessor(2048, 1, 1);
  proc.onaudioprocess = (e) => {
    const d = new Float32Array(e.inputBuffer.getChannelData(0)); chunks.push(d); onChunk?.(e.inputBuffer);
    onLevel?.(Math.min(1, Math.sqrt(d.reduce((a, b) => a + b * b, 0) / d.length) * 7));
  };
  src.connect(proc); proc.connect(ctx.destination); if (FAKE && src.start) src.start();
  return { rate: ctx.sampleRate, ended, stop() { src.disconnect(); proc.disconnect(); stream?.getTracks().forEach((t) => t.stop()); ctx.close(); return wav16(chunks, 16000); } };
}
export const api = async (url, opt) => { const r = await fetch(url, opt); const j = await r.json().catch(() => ({ error: 'Сервер не ответил' })); if (!r.ok && !j.error) j.error = 'Ошибка ' + r.status; return j; };
export const session = () => { let s = localStorage.getItem('probe.session'); if (!s || FAKE) { s = (FAKE ? 'fake-' : 's-') + new Date().toISOString().slice(0, 10); if (!FAKE) localStorage.setItem('probe.session', s); } return s; };
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
