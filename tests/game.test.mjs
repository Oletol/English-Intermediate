// Правила игры: расчёт героя без Firebase и браузера. Запуск: node --test tests/game.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeHero, gameIndex, levelOf, talentState, chapterRelic, priceOf, canBuy, weekNo, petGrows, maxXp } from '../docs/js/game.js';
import { HEROES, PORTRAIT_LEVELS, TALENTS, SCHOOLS, levelCost, ITEMS, ITEM, MOUNTS, RELICS, CHAPTER_RELICS, PLACES, SCENES, GROWN } from '../docs/js/game-config.js';

const items = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1) }));
const content = { sections: [
  { id: 'grammar1', title: 'Grammar in use', subtitle: 'Present tenses', blocks: [
    { type: 'exercise', id: 'g1', kind: 'gap', title: 'Simple or continuous', items: items(10) },
    { type: 'exercise', id: 'g2', kind: 'open', title: 'News', minWords: 100, items: items(1) }] },
  { id: 'vocabulary', title: 'Vocabulary', blocks: [{ type: 'exercise', id: 'v1', kind: 'gap', title: 'Phrasal verbs with give', items: items(5) }] }] };
const unit = { id: 'u1', title: 'U', sections: [{ id: 'grammar1', title: 'Grammar in use' }, { id: 'vocabulary', title: 'Vocabulary' }], game: gameIndex({ id: 'u1' }, content) };
const res = (n, ok) => Object.fromEntries(items(n).map((it, i) => [it.id, { given: 'x', ok: i < ok }]));
const text = (n) => Array(n).fill('word').join(' ');
const base = { units: [unit], group: { releasedEx: { u1: ['g1'] } }, exr: { u1: { items: { g1: res(10, 8) } } }, today: 20000 };

test('упражнения распределяются по талантам', () => {
  const ex = unit.game.ex;
  assert.deepEqual([ex.g1.s, ex.g1.b, ex.g2.s, ex.v1.s, ex.v1.b], ['grammar', 'tenses', 'writing', 'vocab', 'phrases']);
  const w = gameIndex({ id: 'w1', track: 'watch' }, { sections: [{ id: 'e', title: 'E', blocks: [
    { type: 'exercise', id: 'a', kind: 'gap', title: 'What happened when', items: [] }, { type: 'exercise', id: 'b', kind: 'gap', title: 'Phrase partners', items: [] },
    { type: 'exercise', id: 'c', kind: 'gap', title: 'Anything', skill: 'grammar', branch: 'patterns', items: [] }] }] }).ex;
  assert.deepEqual([w.a.s, w.a.b, w.b.s, w.c.s, w.c.b], ['reading', 'story', 'vocab', 'grammar', 'patterns']);
});
test('ветка таланта определяется по разделу и названию, если в файле курса её нет', () => {
  const b = (sec, skill, title) => { const e = gameIndex({ id: 'u' }, { sections: [{ id: sec, title: sec, blocks: [{ type: 'exercise', id: 'x', kind: 'gap', skill, title, items: [] }] }] }).ex.x; return `${e.s}.${e.b}`; };
  assert.deepEqual([b('listening', 'reading', 'Note completion'), b('supplementary', 'reading', 'Text 1'), b('vocabulary2', 'vocab', 'Word formation: good fences'), b('vocabulary2', 'vocab', 'Idioms for people'), b('vocabulary2', 'vocab', 'In real life')],
    ['reading.story', 'reading.detail', 'vocab.forms', 'vocab.phrases', 'vocab.']);
});
test('опыт только за проверенное; скрытый результат опыта не даёт', () => {
  assert.equal(computeHero(base).xp, 10 + 16);
  assert.equal(computeHero({ ...base, group: {} }).xp, 0);
  const h = computeHero({ ...base, group: {}, exr: {}, subs: { u1: { answers: { g1: { 1: 'a', 2: 'b', 3: ' ' } } } } });
  assert.deepEqual([h.xp, h.pending, h.pendingTasks], [0, 6, 1]);
});
test('юнит, проверенный целиком, не считается дважды', () => {
  const h = computeHero({ ...base, group: { ...base.group, releasedUnits: ['u1'] }, results: { u1: { auto: { g1: res(10, 8) } } } });
  assert.equal(h.xp, 26);
});
test('текст, доработка и глава', () => {
  const g = { releasedEx: { u1: ['g1'] }, feedbackEx: { u1: ['g2'] } };
  const fb = (n, rev) => ({ u1: { items: { g1: res(10, 8) }, feedback: { g2: { 1: { text: text(n) } } }, ...(rev ? { rev: { g2: rev } } : {}) } });
  assert.equal(computeHero({ ...base, group: g, exr: fb(50) }).sources.writing, 20);
  const h = computeHero({ ...base, group: g, exr: fb(120, 5) });
  assert.equal(h.sources.writing, 40 + 30, 'не больше двух наград за доработку');
  assert.equal(h.sources.chapter, 30);
  assert.equal(h.chapters.filter((c) => c.done).length, 1);
});
test('уровни растут без пропусков', () => {
  assert.equal(levelOf(0).level, 1); assert.equal(levelOf(249).level, 1); assert.equal(levelOf(250).level, 2); assert.equal(levelOf(600).level, 3);
});
test('с 16 уровня цена не растёт, раньше – как прежде', () => {
  assert.deepEqual([1, 5, 15, 16, 17, 40].map(levelCost), [250, 650, 1650, 1700, 1700, 1700]);
});
test('глава засчитывается при 80% проверенных упражнений', () => {
  const ids = Array.from({ length: 10 }, (_, i) => 'x' + i), u = { id: 'u1', sections: [{ id: 's', title: 'S' }], game: { ex: Object.fromEntries(ids.map((id) => [id, { sec: 's', s: 'grammar', b: '', n: 5 }])) } };
  const run = (n) => computeHero({ units: [u], group: { releasedEx: { u1: ids } }, exr: { u1: { items: Object.fromEntries(ids.slice(0, n).map((id) => [id, res(5, 5)])) } } });
  assert.deepEqual([run(7).chapters[0].done, run(8).chapters[0].done, run(8).chapters[0].need], [false, true, 8]);
});
test('победа в тесте юнита даёт очко таланта, одно на юнит', () => {
  const group = { tests: { 'u1--a': { unitId: 'u1', released: true }, 'u1--b': { unitId: 'u1', released: true }, 'u2--a': { unitId: 'u2', released: true } } }, r = (score) => ({ score, max: 60 });
  const pts = (tests) => { const h = computeHero({ group, tests }); return h.points - (h.level - 1); };
  assert.deepEqual([pts({ 'u1--a': r(41) }), pts({ 'u1--a': r(42) }), pts({ 'u1--a': r(60), 'u1--b': r(60) }), pts({ 'u1--a': r(60), 'u2--a': r(60) })], [0, 1, 1, 2]);
});
test('опыт за задание: сколько можно получить и сколько получено', () => {
  const ex = unit.game.ex; assert.deepEqual([ex.g1, ex.g2, { talk: 'g1' }, { talk: true }].map(maxXp), [30, 40, 5, 15]);
  assert.deepEqual(computeHero(base).earned, { 'u1/g1': 26 });
});
const xpTo = (level) => Array.from({ length: level - 1 }, (_, i) => levelCost(i + 1)).reduce((a, b) => a + b, 0);
const quest = (xp) => ({ q: { title: 'x', xp, done: true } });
const T = (k) => TALENTS.find((t) => t.key === k);
test('талант открывает уровень или число заданий, но не сам опыт', () => {
  let h = computeHero({ awards: { quests: quest(xpTo(3) - 1) } });
  assert.deepEqual([h.level, h.points, talentState(h, T('speech')).can], [2, 1, false], 'очко есть, но уровень мал');
  h = computeHero({ awards: { quests: quest(xpTo(3)) } });
  assert.ok(talentState(h, T('speech')).can); assert.ok(!talentState(h, T('fluency')).can);
  h = computeHero({ awards: { quests: quest(xpTo(6)) }, hero: { hero: 'elf-f', ranks: { speech: 1 } } });
  assert.ok(talentState(h, T('fluency')).can, 'развилка с 6 уровня'); assert.ok(!talentState(h, T('speech')).can, 'второй ранг с 11 уровня');
  // путь через упражнения: уровень 2, но заданий достаточно
  const n = T('grammar').goals[0], ids = Array.from({ length: n }, (_, i) => 'x' + i);
  const u = { id: 'u1', sections: [], game: { ex: Object.fromEntries(ids.map((id) => [id, { sec: 's', s: 'grammar', b: 'tenses', n: 5 }])) } };
  const run = (ok) => computeHero({ units: [u], group: { releasedEx: { u1: ids } }, exr: { u1: { items: Object.fromEntries(ids.map((id) => [id, res(5, ok)])) } }, awards: { quests: quest(100) } });
  h = run(3); assert.equal(h.level, 2); assert.ok(talentState(h, T('grammar')).can);
  h = run(2); assert.equal(h.metrics['ex:grammar'], 0, 'меньше 60% верных – упражнение не засчитано');
});
test('бонусы талантов', () => {
  const speech = [{ t: 'fluency', n: 20 }], before = computeHero({ awards: { speech } }).xp;
  const h = computeHero({ awards: { speech }, hero: { hero: 'elf-f', ranks: { speech: 1, fluency: 1, hacked: 99, vocab: 'x' } } });
  assert.equal(h.xp, before + 10 + 20); assert.equal(h.spent, 2);
});
test('обсуждения: отметка студента засчитывается после проверки или даты преподавателя', () => {
  const c = structuredClone(content); c.sections[0].blocks.push({ type: 'discussion', id: 'g1-talk', for: 'g1' }, { type: 'discussion', id: 'sp1', task: true });
  const u = { ...unit, game: gameIndex({ id: 'u1' }, c) }, subs = { u1: { answers: { 'g1-talk': { done: '2026-12-23' }, sp1: { done: '2026-12-23' } } } };
  let h = computeHero({ units: [u], subs }); assert.deepEqual([h.xp, h.talks, h.talksWaiting, h.pendingTasks], [0, 0, 2, 0]);
  h = computeHero({ ...base, units: [u], subs }); assert.deepEqual([h.sources.speech, h.talks, h.talksWaiting], [5, 1, 1]);
  h = computeHero({ ...base, units: [u], subs, group: { ...base.group, dates: { u1: { sp1: { done: '2026-12-23' } } } } }); assert.equal(h.sources.speech, 20);
  assert.equal(h.chapters[0].total, 2, 'обсуждения не мешают закрыть главу');
  h = computeHero({ units: [u], subs: { u1: { answers: { 'g1-talk': { done: '' } } } } }); assert.equal(h.talksWaiting, 0);
});
test('старые упражнения сохраняют опыт, но не входят в главу; служебные ключи не считаются', () => {
  const c = structuredClone(content); c.sections[0].blocks[0].old = true;
  c.sections[1].blocks.push({ type: 'exercise', id: 'l1', kind: 'gap', title: 'Notes', skill: 'listening', items: items(4) }, { type: 'exercise', id: 't1', kind: 'open', title: 'Say it', minWords: 50, transcript: true, items: items(1) });
  const g = gameIndex({ id: 'u1' }, c), u = { ...unit, game: g };
  assert.deepEqual([g.ex.l1.s, g.ex.l1.b, g.ex.t1.s], ['reading', 'story', 'speech']);
  const h = computeHero({ ...base, units: [u] }); assert.equal(h.xp, 26);
  assert.deepEqual([h.chapters[0].total, h.chapters[0].checked, h.chapters[0].items], [1, 0, 1]);
  assert.equal(computeHero({ units: [u], subs: { u1: { answers: { t1: { _speech: '{"wpm":90}' } } } } }).pendingTasks, 0);
  const t = computeHero({ ...base, units: [u], group: { feedbackEx: { u1: ['t1'] } }, exr: { u1: { feedback: { t1: { 1: { text: text(50) } } } } } });
  assert.deepEqual([t.sources.speech, t.metrics.texts, t.talks], [40, 0, 1]);
});
test('недели подряд: пропуск не обнуляет лучший результат', () => {
  const d = (n) => 20000 - n * 7;
  const h = computeHero({ activity: { days: { [d(5)]: 3, [d(4)]: 3, [d(3)]: 3, [d(0)]: 70 } }, today: 20000 });
  assert.deepEqual([h.streak.best, h.streak.now, h.days], [3, 1, 4]);
  assert.equal(h.weekly[1].value, 70); assert.equal(h.weekly[1].times, 1);
  assert.equal(weekNo(4) - weekNo(3), 1, 'неделя начинается в понедельник (5.01.1970)');
});
test('вещи: нужен и уровень, и золото; некупленное не надевается', () => {
  const awards = { quests: quest(xpTo(5)) };
  let h = computeHero({ awards, hero: { hero: 'elf-f', gear: { head: 0 } } });
  assert.equal(h.level, 5); assert.equal(h.gold, xpTo(5) / 2);
  assert.equal(h.gear.head, undefined, 'уровень сам по себе вещь не даёт');
  assert.ok(canBuy(h, 'head:0')); assert.ok(!canBuy(h, 'weapon:5'), 'уровень мал');
  h = computeHero({ awards, hero: { hero: 'elf-f', bought: ['head:0'], gear: { head: 0 } } });
  assert.equal(h.gear.head, 0); assert.equal(h.gold, xpTo(5) / 2 - priceOf('head:0'));
});
test('баланс: золота хватает не больше чем на половину доступных вещей', () => {
  for (const L of [3, 5, 10, 15, 20, 23]) {
    const cost = [...ITEMS, ...MOUNTS].filter((o) => o.level <= L).reduce((n, o) => n + priceOf(o.key), 0);
    assert.ok(xpTo(L) / 2 < cost / 2, `уровень ${L}`); assert.ok(xpTo(L) / 2 > cost / 5, `уровень ${L}: слишком трудно`);
  }
});
test('карта: юниты учебника по порядку, без Watch & Talk', () => {
  const u2 = { id: 'u2', order: 2, title: 'Next', status: 'soon', sections: [] }, w = { id: 'w9', order: 0, track: 'watch', sections: [] };
  const h = computeHero({ ...base, units: [u2, w, { ...unit, order: 1 }], group: { tests: { 'u1--t': { unitId: 'u1', open: true, title: 'Test' } } } });
  assert.deepEqual(h.journey.map((x) => [x.id, x.soon, x.done]), [['u1', false, 0], ['u2', true, 0]]);
  assert.equal(h.bosses[0].unit, 'u1');
});
test('данные настроек целы', () => {
  assert.equal(PLACES.length, 12); assert.equal(SCENES.length, ITEMS.filter((o) => o.slot === 'scene').length);
  assert.equal(GROWN.length, ITEMS.filter((o) => o.slot === 'friend').length); assert.equal(petGrows(ITEM['friend:0']), 9);
  assert.equal(new Set(TALENTS.map((t) => t.key)).size, 18);
  assert.equal(new Set(ITEMS.map((o) => o.key)).size, ITEMS.length);
  for (const t of TALENTS) assert.ok(t.goals[0] < t.goals[1] && t.goals[1] < t.goals[2] && t.levels[0] < t.levels[1] && t.levels[1] < t.levels[2] && !!t.xp !== !!t.gold, t.key);
  for (const r of Object.values(CHAPTER_RELICS)) assert.ok(RELICS[r]);
  assert.ok(RELICS[chapterRelic('u9/new')]); assert.equal(SCHOOLS.length, 6); assert.equal(MOUNTS.length, 12); assert.equal(new Set(MOUNTS.map((m) => m.sheet + m.cell)).size, 12);
  for (const h of Object.values(HEROES)) assert.equal(h.names.length, PORTRAIT_LEVELS.length);
  for (const o of ITEMS) assert.ok(o.level >= 1 && ITEM[o.key] === o);
});
