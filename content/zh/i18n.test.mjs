// Переводы уроков: ничего не пропущено, упражнения остались решаемыми, звук и id общие для всех языков.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadContent } from '../../packs/zh/content.mjs';
import { walk, planView, checkTranslation, CYR } from '../../packs/zh/localize.mjs';
import { checkExercise } from '../../packs/zh/build/check.mjs';

const DIR = new URL('.', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8')), load = (lang) => loadContent({ contentDir: DIR, audioDir: 'нет', lang }), ru = load('ru');
const cyr = (o, at = '') => (typeof o === 'string' ? (CYR.test(o) ? [`${at}: ${o}`] : []) : o && typeof o === 'object' ? Object.entries(o).filter(([k]) => !['topic', 'official', 'url'].includes(k)).flatMap(([k, v]) => cyr(v, `${at}.${k}`)) : []);
for (const lang of ['az', 'en']) {
  const c = load(lang);
  test(`${lang}: в уроках, плане и введении не осталось русского`, () => {
    assert.deepEqual([...new Set(c.missing)], []);
    const left = [...[...c.days.values()].flatMap((d) => cyr({ ...d, words: d.words.map(({ level, ...w }) => w) }, d.id)), ...cyr(c.course, 'курс'), ...cyr(c.allPoints, 'карта'), ...cyr(c.intro, 'введение'), ...[...c.drills.values()].flatMap((d) => cyr(d, d.id))];
    assert.deepEqual(left, []);
  });
  test(`${lang}: переводы прошли проверку, лишних и устаревших нет`, () => {
    const plan = read('./curriculum.json'), check = (name, o) => { const d = read(`./i18n/${lang}/${name}.json`), used = new Set(), bad = []; walk(o, (x) => { used.add(x.key); const t = d[x.key]; if (t) checkTranslation(x.ru, t, lang, x.field).forEach((b) => bad.push(`${name}: ${x.ru} → ${t} (${b})`)); }); assert.deepEqual(bad, []); assert.deepEqual(Object.keys(d).filter((k) => !used.has(k)), [], `${name}: устаревшие строки`); };
    check('plan', planView(plan)); check('tones', read('./tones.json').minimal); check('notes', read('./line-notes.json')); check('signs', read('./signs.json').signs); check('life-words', read('./life-words.json').words); for (const f of fs.readdirSync(new URL('./lessons/', import.meta.url))) check(f.replace('.json', ''), read(`./lessons/${f}`));
  });
  test(`${lang}: упражнения решаемы, id и китайский текст те же`, () => {
    for (const [id, d] of c.days) { const r = ru.days.get(id); for (const e of [...d.exercises, ...d.grammar.map((g) => g.exercise)]) assert.deepEqual(checkExercise(e), [], `${id} ${e.id || ''} ${JSON.stringify(e.options || e.pairs)}`);
      assert.deepEqual(d.dialogue.map((l) => [l.id, l.text, l.sex, l.hero]), r.dialogue.map((l) => [l.id, l.text, l.sex, l.hero])); assert.equal(new Set(d.dialogue.map((l) => l.who)).size, new Set(r.dialogue.map((l) => l.who)).size, `${id}: разные люди получили одно имя`); }
    assert.deepEqual([...c.words.keys()], [...ru.words.keys()]); assert.deepEqual(c.intro.letters.map((g) => g.rows.map((x) => [x.l, x.ex.w || x.ex.syl])), ru.intro.letters.map((g) => g.rows.map((x) => [x.l, x.ex.w || x.ex.syl])));
  });
}
