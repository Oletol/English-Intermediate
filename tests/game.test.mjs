// Правила игры: расчёт героя без Firebase и браузера. Запуск: node --test tests/game.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeHero, gameIndex, levelOf, talentState, chapterRelic, priceOf, weekNo } from '../docs/js/game.js';
import { TALENTS, SCHOOLS, ITEMS, ITEM, MOUNTS, RELICS, CHAPTER_RELICS } from '../docs/js/game-config.js';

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
  assert.equal(levelOf(0).level, 1); assert.equal(levelOf(179).level, 1); assert.equal(levelOf(180).level, 2); assert.equal(levelOf(380).level, 3);
});
test('развилка открывается после первого таланта, бонус добавляется к опыту', () => {
  const rich = { ...base, awards: { quests: { q: { title: 'x', xp: 300, done: true } } } };
  const root = TALENTS.find((t) => t.key === 'speech'), fork = TALENTS.find((t) => t.key === 'fluency');
  const speech = [{ t: 'fluency', n: 20 }];
  let h = computeHero({ ...rich, awards: { ...rich.awards, speech } });
  assert.ok(h.points >= 2); assert.ok(talentState(h, root).can); assert.ok(!talentState(h, fork).can);
  const before = h.xp;
  h = computeHero({ ...rich, awards: { ...rich.awards, speech }, hero: { hero: 'elf-f', ranks: { speech: 1, fluency: 1, hacked: 99, vocab: 'x' } } });
  assert.equal(h.xp, before + 10 + 20); assert.equal(h.spent, 2);
});
test('недели подряд: пропуск не обнуляет лучший результат', () => {
  const d = (n) => 20000 - n * 7;
  const h = computeHero({ activity: { days: { [d(5)]: 3, [d(4)]: 3, [d(3)]: 3, [d(0)]: 50 } }, today: 20000 });
  assert.deepEqual([h.streak.best, h.streak.now, h.days], [3, 1, 4]);
  assert.equal(h.weekly[1].value, 50); assert.equal(h.weekly[1].times, 1);
  assert.equal(weekNo(4) - weekNo(3), 1, 'неделя начинается в понедельник (5.01.1970)');
});
test('золото и покупки: чужая вещь не надевается', () => {
  const awards = { quests: { q: { xp: 900, done: true } } };
  let h = computeHero({ awards, hero: { hero: 'elf-f', gear: { weapon: 11, head: 0 } } });
  assert.equal(h.gear.weapon, undefined); assert.equal(h.gear.head, 0); assert.equal(h.gold, 450);
  h = computeHero({ awards, hero: { hero: 'elf-f', bought: ['weapon:5'], gear: { weapon: 5 } } });
  assert.equal(h.gear.weapon, 5); assert.equal(h.gold, 450 - priceOf('weapon:5'));
});
test('данные настроек целы', () => {
  assert.equal(new Set(TALENTS.map((t) => t.key)).size, 18);
  assert.equal(new Set(ITEMS.map((o) => o.key)).size, ITEMS.length);
  for (const t of TALENTS) assert.ok(t.goals[0] < t.goals[1] && t.goals[1] < t.goals[2] && !!t.xp !== !!t.gold, t.key);
  for (const r of Object.values(CHAPTER_RELICS)) assert.ok(RELICS[r]);
  assert.ok(RELICS[chapterRelic('u9/new')]); assert.equal(SCHOOLS.length, 6); assert.equal(MOUNTS.length, 6);
  for (const o of ITEMS) assert.ok(o.level >= 1 && ITEM[o.key] === o);
});
