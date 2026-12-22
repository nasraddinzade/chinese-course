// Ни одной русской строки мимо перевода: разбираем код интерфейса и сверяем со словарями.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseAst } from 'rolldown/parseAst';

const CYR = /[А-Яа-яЁё]/, read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), ph = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
const web = ['web/src', 'web/src/steps', 'web/src/screens'].flatMap((d) => fs.readdirSync(d).filter((f) => /\.jsx?$/.test(f)).map((f) => `${d}/${f}`)), files = [...web, 'packs/zh/web.jsx', 'packs/zh/intro.jsx'];
const keys = new Set(), loose = [];
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  (function walk(n, inside) {
    if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach((x) => walk(x, inside)); return; }
    if (n.type === 'CallExpression' && ['tr', 'trx'].includes(n.callee.name)) { if (n.arguments[0].type === 'Literal') keys.add(n.arguments[0].value); n.arguments.forEach((a, i) => walk(a, i === 0)); return; }
    if (n.type === 'CallExpression' && n.callee.name === 'plural' && n.arguments[1]?.type === 'Literal') { keys.add(n.arguments.slice(1).map((a) => a.value).join('|')); walk(n.arguments[0], false); return; }
    const text = n.type === 'JSXText' || (n.type === 'Literal' && typeof n.value === 'string') ? n.value : n.type === 'TemplateElement' ? n.value.raw : '';
    if (CYR.test(text) && !inside && !['Русский', 'Язык'].includes(text)) loose.push(`${f}: ${text.trim()}`);
    for (const k in n) if (k !== 'parent') walk(n[k], inside);
  })(parseAst(src, { lang: 'jsx' }), false);
}
test('все русские подписи обёрнуты в tr', () => assert.deepEqual(loose.filter((x) => !x.startsWith('web/src/i18n.jsx')), []));
for (const l of ['az', 'en']) test(`${l}: у каждой подписи есть перевод, вставки на месте, кириллицы нет`, () => {
  const d = { ...read(`engine/i18n/${l}.json`), ...read(`packs/zh/i18n/${l}.json`) };
  assert.deepEqual([...keys].filter((k) => !d[k]), []);
  for (const [k, v] of Object.entries(d)) { assert.equal(ph(k), ph(v), k); assert.doesNotMatch(v, CYR, k); }
});
test('сообщения сервера и пакета переведены', () => {
  const src = ['engine/server.mjs', 'engine/reset.mjs', 'engine/cards.mjs', 'packs/zh/pack.mjs', 'packs/zh/content.mjs'].map((f) => fs.readFileSync(f, 'utf8')).join('\n'), py = fs.readFileSync('packs/zh/py/worker.py', 'utf8'), game = fs.readFileSync('engine/game.mjs', 'utf8'), an = fs.readFileSync('engine/analyzer.mjs', 'utf8');
  const need = [...src.matchAll(/(?:\bt|\btt|t_|tr\(\)|\bL)\('([^']*[А-Яа-я][^']*)'/g), ...src.matchAll(/bad\(reply, '([^']+)'/g), ...py.matchAll(/return {"error": "([^"{]+)"/g), ...game.matchAll(/\[\d+, '([^']+)'\]/g), ...an.matchAll(/error: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(need.length > 45, String(need.length)); for (const l of ['az', 'en']) { const d = { ...read(`engine/i18n/${l}.json`), ...read(`packs/zh/i18n/${l}.json`) }; assert.deepEqual([...new Set(need)].filter((k) => !d[k]), [], l); }
});
