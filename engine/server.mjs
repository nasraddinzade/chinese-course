// Сервер приложения. Слушает только 127.0.0.1. Про конкретный язык не знает: всё языковое приходит из пакета.
//   node engine/server.mjs [--open]
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { ROOT, DATA_DIR, DB_PATH, AUDIO_DIR, VOICE_DIR, DIST_DIR, HOST, PORT, PACK } from './config.mjs';
import { openDb, getSettings, setSettings, dayOf, addDays } from './db.mjs';
import { makeT } from './i18n.mjs';
import { openUrl } from './paths.mjs';
import { reviewStore, LEARNED_BOX } from './review.mjs';
import { gameStore } from './game.mjs';
import { sessionStore, DAY_STEPS } from './session.mjs';
import { buildCard, dictation, enrich, shadowLines } from './cards.mjs';
import { resetStore } from './reset.mjs';
import { createAnalyzer } from './analyzer.mjs';

const KINDS = ['word', 'line', 'point', 'drill', 'sign'];

export async function createServer({ pack, dbPath = DB_PATH, audioDir = path.join(AUDIO_DIR, pack.id), voiceDir = path.join(VOICE_DIR, pack.id), port = PORT, analyzer } = {}) {
  const db = openDb(dbPath), review = reviewStore(db, pack.id), game = gameStore(db);
  // Содержимое для каждого языка объяснений своё; id одинаковые, поэтому прогресс общий.
  const loaded = new Map(), lang = () => getSettings(db).lang, t = (s, v) => makeT(lang())(s, v);
  // Озвучка может ещё идти: появились новые файлы — перечитываем, перезапуск не нужен
  let seen = 0; const fresh = () => { let m = 0; try { m = fs.statSync(path.join(audioDir, 'index.json')).mtimeMs; } catch { /* звука пока нет */ } if (m !== seen) { seen = m; loaded.clear(); } };
  const content = () => { fresh(); const l = lang(); if (!loaded.has(l)) loaded.set(l, { ...pack.load({ audioDir, lang: l }), t: makeT(l) }); return loaded.get(l); };
  content(); fs.mkdirSync(voiceDir, { recursive: true });
  const session = sessionStore({ db, pack, content, review, game, settings: () => getSettings(db), introDone: () => setSettings(db, { intro: true }) });
  const reset = resetStore({ db, pack, content, dir: path.join(path.dirname(dbPath), 'backups'), tr: () => t });
  const voice = analyzer || createAnalyzer(pack.analyzer({ dataDir: DATA_DIR }), { log: (m) => console.log(m) });
  const app = Fastify({ bodyLimit: 20e6 });
  app.addContentTypeParser('audio/wav', { parseAs: 'buffer' }, (req, body, done) => done(null, body));
  const allowed = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`, ...(process.env.DEV_ORIGIN ? [process.env.DEV_ORIGIN] : [])]);
  app.addHook('onRequest', async (req, reply) => { // чужая страница в браузере не должна писать сюда
    const o = req.headers.origin; if (o && !allowed.has(o)) return reply.code(403).send({ error: t('Чужой источник запроса') });
    if (!['127.0.0.1', 'localhost'].includes(String(req.headers.host).split(':')[0])) return reply.code(403).send({ error: t('Чужой адрес') });
  });
  app.setErrorHandler((e, req, reply) => { if (!e.statusCode || e.statusCode >= 500) console.error(e); reply.code(e.statusCode || 500).send({ error: e.statusCode < 500 ? t('Неверный запрос') : t('Ошибка сервера: {why}', { why: e.message }) }); });
  const bad = (reply, error, code = 400) => reply.code(code).send({ error: t(error) });

  const richPoint = (g) => enrich({ ...g, exercise: g.exercise && enrich(g.exercise, content()) }, content());
  const learnedSigns = () => new Set(review.all().filter((i) => i.kind === 'sign').map((i) => i.ref));
  const progress = () => {
    const items = review.all(), days = session.allDays(), of = (k) => items.filter((i) => i.kind === k), done = [...days.values()].filter((d) => d.done).length, today = dayOf();
    const learned = (k) => of(k).filter((i) => i.box >= LEARNED_BOX).length;
    return { game: game.summary(), days: { done, ready: content().days.size, total: content().course.length * 2 }, lessons: { done: content().course.filter((l) => l.ready && l.days.every((d) => days.get(d.id)?.done)).length, total: content().course.length },
      words: { met: of('word').length, learned: learned('word') }, points: { met: of('point').length, learned: learned('point'), total: content().allPoints.length }, signs: { met: of('sign').length, learned: learned('sign'), total: content().signs?.size || 0 }, lines: { met: of('line').length, learned: learned('line') },
      due: review.dueCount(today), ahead: Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i); return { day: d, n: items.filter((x) => (i ? x.due === d : x.due <= d)).length }; }),
      accuracy: db.prepare("SELECT kind, COUNT(*) AS n, SUM(ok) AS ok FROM answers WHERE pack = ? AND day >= ? GROUP BY kind").all(pack.id, addDays(today, -13)) };
  };

  app.get('/api/state', async () => ({ pack: { id: pack.id, title: t(pack.title), speech: pack.speech }, settings: getSettings(db), game: game.summary(), due: review.dueCount(dayOf()), session: session.current() || null, plan: session.plan(), finishedToday: session.finishedToday(), voice: voice.status(), signs: content().signs?.size ? { known: [...learnedSigns()].map((id) => content().signs.get(id)?.c).filter(Boolean), total: content().signs.size } : null }));
  app.get('/api/course', async () => { const st = session.allDays(); return content().course.map((l) => ({ ...l, days: l.days.map((d) => ({ ...d, steps: st.get(d.id)?.steps || {}, done: st.get(d.id)?.done || null })) })); });
  app.get('/api/day/:id', async (req, reply) => { const d = content().days.get(req.params.id); if (!d) return bad(reply, 'Этот урок ещё не готов', 404); return { ...d, grammar: d.grammar.map(richPoint), exercises: d.exercises.map((e) => enrich(e, content())), steps: DAY_STEPS, progress: session.dayState(d.id), shadow: shadowLines(d).map((l) => l.id), dictation: dictation(d, content()) }; });
  app.post('/api/day/:id/step', async (req, reply) => session.completeStep(req.params.id, req.body?.kind) || bad(reply, 'Нет такого шага', 404));
  app.get('/api/points', async () => { const items = new Map(review.all().filter((i) => i.kind === 'point').map((i) => [i.ref, i])); return content().allPoints.map((p) => { const i = items.get(p.id), g = content().points.get(p.id); return { ...p, title: g?.title || p.ru, box: i ? i.box : null, right: i?.right_n || 0, wrong: i?.wrong_n || 0, due: i?.due || null }; }); });
  app.get('/api/points/:id', async (req, reply) => { const g = content().points.get(req.params.id); if (!g) return bad(reply, 'Эта конструкция появится в следующих уроках', 404); const d = content().days.get(g.day); return { ...richPoint(g), said: g.lines.map((l) => ({ line: d.dialogue[l.n], part: l.part })).filter((x) => x.line) }; });
  app.get('/api/word/:w', async (req, reply) => content().words.get(`w-${req.params.w}`) || bad(reply, 'Этого слова нет в уроках', 404));

  app.post('/api/session', async () => session.start());
  app.post('/api/session/:id', async (req, reply) => session.save(Number(req.params.id), req.body || {}) || bad(reply, 'Занятие не найдено или уже закончено', 404));
  app.post('/api/session/:id/finish', async (req, reply) => { const s = session.finish(Number(req.params.id)); return s ? { ...s, progress: progress() } : bad(reply, 'Занятие не найдено', 404); });

  app.get('/api/review', async () => { const q = review.queue(dayOf(), getSettings(db).reviewCap); return { moved: q.moved, cards: q.items.map((i) => buildCard(i, content(), pack, Math.random, learnedSigns())).filter(Boolean) }; });
  app.post('/api/answer', async (req, reply) => {
    const { kind, ref, ok, data } = req.body || {}; if (!KINDS.includes(kind) || typeof ref !== 'string' || typeof ok !== 'boolean') return bad(reply, 'Неверный ответ');
    if (kind === 'drill' && !ok && content().drills.has(ref)) review.add([{ kind, ref }], dayOf()); // ошибка в тоне сама приходит завтра
    const before = review.get(kind, ref), item = review.answer(kind, ref, ok, dayOf(), data); if (ok && !(before && before.last === dayOf())) game.add('answer', 1, { kind });
    return { item };
  });
  app.post('/api/items', async (req, reply) => { const { kind, ref } = req.body || {}, map = { word: content().words, line: content().lines, point: content().points, drill: content().drills, sign: content().signs }[kind]; if (!map?.has(ref)) return bad(reply, 'Нет такого элемента', 404); return { added: review.add([{ kind, ref, lesson: map.get(ref).lesson }], dayOf()) }; });
  app.get('/api/items/:kind/:ref', async (req) => ({ saved: !!review.get(req.params.kind, req.params.ref) }));
  app.delete('/api/items/:kind/:ref', async (req) => ({ removed: review.remove(req.params.kind, req.params.ref) }));
  app.get('/api/progress', async () => progress());
  app.get('/api/drills', async (req) => { const weak = review.all().filter((i) => i.kind === 'drill' && i.box < 3).map((i) => i.ref), last = session.lastDay() || session.nextDay(); return pack.drills(content(), { n: Math.min(40, Number(req.query.n) || 12), set: req.query.set || null, lesson: last ? content().days.get(last).lesson : 1, weak }); });
  // ---- Знаки письма: только если их даёт пакет ----
  app.get('/api/signs', async () => { const items = new Map(review.all().filter((i) => i.kind === 'sign').map((i) => [i.ref, i.box])); return [...(content().signs?.values() || [])].map((s) => ({ ...s, box: items.has(s.id) ? items.get(s.id) : null })); });
  app.get('/api/signs/next', async (req) => pack.signLesson?.(content(), learnedSigns(), { n: Math.min(10, Number(req.query.n) || 5) }) || { batch: [], questions: [] });
  app.post('/api/signs/learned', async (req) => ({ added: session.learnSigns(req.body?.learned) }));
  app.get('/api/strokes/:c', async (req, reply) => pack.strokes?.(req.params.c) || bad(reply, 'Не найдено', 404));
  app.get('/api/intro', async (req, reply) => pack.intro?.(content()) || bad(reply, 'Вводной части нет', 404));
  app.post('/api/typed', async (req, reply) => { const l = content().lines.get(req.body?.ref); return l ? pack.checkTyped(l, String(req.body.text ?? '').slice(0, 300)) : bad(reply, 'Нет такой фразы', 404); });
  app.get('/api/settings', async () => getSettings(db));
  app.put('/api/settings', async (req) => setSettings(db, req.body));

  // ---- Обнуление: сначала показать, что пропадёт, потом требуется точная фраза ----
  const answer = (reply, r) => (r.error ? bad(reply, r.error, r.code) : r);
  app.get('/api/reset', async (req, reply) => reset.preview(req.query.scope, req.query.id) || bad(reply, 'Такого дня или урока нет', 404));
  app.post('/api/reset', async (req, reply) => answer(reply, reset.run(req.body?.scope, req.body?.id, req.body?.phrase)));
  app.post('/api/reset/undo', async (req, reply) => answer(reply, reset.undo(req.body?.backup)));

  // ---- Голос ----
  app.post('/api/voice/warm', async () => { voice.start(); return voice.status(); });
  app.post('/api/voice/:key', async (req, reply) => {
    const ref = /^[a-f0-9]{16}$/.test(req.params.key) && pack.reference(content(), req.params.key, audioDir); if (!ref) return bad(reply, 'Нет образца для сравнения', 404);
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) return bad(reply, 'Пустая запись: проверьте микрофон');
    const day = dayOf(), dir = path.join(voiceDir, day), name = `${req.params.key}-${Date.now()}.wav`, file = path.join(dir, name); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, req.body);
    const test = 'test' in req.query; // проверка без микрофона: чужой голос не должен попасть в картину голоса ученика
    const r = await voice.ask({ path: file, ref, history: test ? null : recent() });
    if (r.error || test) fs.rmSync(file, { force: true }); else if (r.accept) game.add('voice', 1, { key: req.params.key });
    if (r.error) r.error = voiceError(r.error);
    return { ...r, file: r.error || test ? null : `${day}/${name}` };
  });
  /** Причины от процесса разбора: известные переводим, технические подробности ученику не показываем. */
  const voiceError = (e) => (/Остальные упражнения работают/.test(e) ? t('Разбор голоса недоступен. Остальные упражнения работают.') : /^Разбор не удался/.test(e) ? t('Разбор не удался. Попробуйте ещё раз.') : (pack.t?.(lang()) || t)(e) === e ? t(e) : pack.t(lang())(e));
  const recent = () => { const out = []; for (const d of fs.readdirSync(voiceDir).sort().reverse()) { for (const f of fs.readdirSync(path.join(voiceDir, d)).filter((x) => x.endsWith('.wav')).sort().reverse()) { out.push(path.join(voiceDir, d, f)); if (out.length >= 40) return out; } } return out; };

  await app.register(fastifyStatic, { root: audioDir, prefix: '/audio/', maxAge: '1d', decorateReply: true, index: false });
  await app.register(fastifyStatic, { root: voiceDir, prefix: '/voice/', decorateReply: false, index: false, cacheControl: false });
  if (fs.existsSync(DIST_DIR)) await app.register(fastifyStatic, { root: DIST_DIR, prefix: '/', decorateReply: false });
  app.setNotFoundHandler((req, reply) => (req.method === 'GET' && !/^\/(api|audio|voice)\//.test(req.url) && fs.existsSync(path.join(DIST_DIR, 'index.html')) ? reply.type('text/html').send(fs.readFileSync(path.join(DIST_DIR, 'index.html'))) : bad(reply, 'Не найдено', 404)));
  app.addHook('onClose', async () => { voice.stop(); db.close(); });
  app.reload = () => loaded.clear();
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'engine', 'server.mjs')) {
  fs.mkdirSync(path.join(AUDIO_DIR, PACK), { recursive: true });
  const pack = (await import(`../packs/${PACK}/pack.mjs`)).default, app = await createServer({ pack });
  try { await app.listen({ host: HOST, port: PORT }); } catch (e) { console.error(e.code === 'EADDRINUSE' ? `Порт ${PORT} занят: возможно, приложение уже запущено.` : e.message); process.exit(1); }
  console.log(`Готово: http://${HOST}:${PORT}`);
  if (process.argv.includes('--open')) openUrl(`http://${HOST}:${PORT}/`);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => app.close().then(() => process.exit(0)));
}
