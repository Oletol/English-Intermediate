// The rules of the game. No Firebase and no page here: the functions take the data and return the hero.
// Experience is always calculated from checked work, so hiding a result or a new check corrects it.
import { INDEX_V, SCHOOLS, TALENTS, RANKS, POINTS_PER_LEVEL, XP, levelCost, WEEKLY, STREAKS, RELICS, CHAPTER_RELICS,
  ITEMS, ITEM, MOUNTS, PRICE, PORTRAIT_LEVELS } from "./game-config.js?v=20261223b";

// ------------------------------------------------------------------ which talent an exercise develops
// An exercise in course.json may say it itself: "skill": "vocab" | "grammar" | "reading" | "writing"
// and "branch": "phrases" | "forms" | "tenses" | "patterns" | "detail" | "story".
// Without these fields the skill is worked out from the section and the title.
const BRANCHES = { vocab: ["phrases", "forms"], grammar: ["tenses", "patterns"], reading: ["detail", "story"], writing: [] };
export function classify(unit, section, ex) {
  const title = String(ex.title || "");
  const pick = (s, b = "") => ({ s, b: BRANCHES[s].includes(b) ? b : "" });
  if (BRANCHES[ex.skill]) return pick(ex.skill, ex.branch);
  if (ex.kind === "open" && Number(ex.minWords) > 0) return pick("writing");
  if (unit.track === "watch")
    return /^(what happened|who said|whose side|real or not|clues and|details and)/i.test(title) ? pick("reading", "story") : pick("vocab", "phrases");
  const sec = `${section.id} ${section.title || ""} ${section.subtitle || ""}`;
  if (/grammar/i.test(sec)) return pick("grammar", /tense/i.test(sec) ? "tenses" : "patterns");
  const forms = /synonym|opposite|part.? of speech|word formation|find the word/i.test(title);
  if (/reading/i.test(sec) && !forms) return pick("reading", "detail");
  if (forms) return pick("vocab", "forms");
  return pick("vocab", /phras|particle|preposition/i.test(title) ? "phrases" : "");
}

// A short index of the exercises, kept in units/{id}.game: the hero can be calculated
// without loading whole units, and also when a unit is closed again.
export function gameIndex(unit, content) {
  const ex = {};
  for (const s of content?.sections || [])
    for (const b of s.blocks || []) {
      if (b.type !== "exercise") continue;
      const c = classify(unit, s, b);
      ex[b.id] = { sec: s.id, s: c.s, b: c.b, n: (b.items || []).length, open: b.kind === "open", w: Number(b.minWords) || 0 };
    }
  return { v: INDEX_V, ex };
}

// ------------------------------------------------------------------ days and weeks
// A day is the number of days since 1 January 1970 in the student's own time zone.
export const dayNo = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
export const weekNo = (day) => Math.floor((day + 3) / 7);      // weeks start on Monday
function weeksInARow(weeks, now) {
  let best = 0, run = 0, prev = null;
  for (const w of weeks) { run = prev !== null && w === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = w; }
  // the current week may still be empty: the streak is alive until it ends
  return { best, now: prev !== null && prev >= now - 1 ? run : 0 };
}

const words = (t) => (String(t || "").match(/[A-Za-zÀ-ÿ]+(?:['’-][A-Za-zÀ-ÿ]+)*/g) || []).length;
const filled = (v) => String(v ?? "").trim() !== "";
export const chapterRelic = (id) => {
  if (id in CHAPTER_RELICS) return CHAPTER_RELICS[id];
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % RELICS.length;
};
export function levelOf(xp) {
  let level = 1, left = xp;
  while (left >= levelCost(level)) { left -= levelCost(level); level += 1; }
  return { level, into: left, need: levelCost(level) };
}

/**
 * units:    [{id, title, track, sections, game}]
 * group:    { releasedEx, feedbackEx, releasedUnits, tests }
 * exr, subs, results: { unitId: document }      tests: { testKey: result }
 * hero:     heroes/{uid} | null    awards: heroAwards/{uid}    activity: activity/{uid}
 */
export function computeHero({ units = [], group = {}, exr = {}, subs = {}, results = {}, tests = {}, hero = null, awards = null, activity = null, today = dayNo() }) {
  const xp = {}, ok = {}, answered = {};
  const add = (o, k, n) => { if (n) o[k] = (o[k] || 0) + n; };
  const earn = (s, b, n) => { add(xp, s, n); if (b) add(xp, `${s}.${b}`, n); };
  let texts = 0, wordCount = 0, revisions = 0, pending = 0, pendingTasks = 0;
  const chapters = [];

  for (const u of units) {
    const index = u.game?.ex || {};
    const doc = exr[u.id] || {}, answers = subs[u.id]?.answers || {};
    const unitDone = (group.releasedUnits || []).includes(u.id) ? results[u.id] : null;
    const relEx = group.releasedEx?.[u.id] || [], fbEx = group.feedbackEx?.[u.id] || [];
    const sec = {};
    for (const [id, e] of Object.entries(index)) {
      const c = (sec[e.sec] ??= { total: 0, checked: 0, items: 0, given: 0 });
      c.total += 1; c.items += e.n;
      const given = Object.values(answers[id] || {}).filter(filled).length;
      let gain = null;
      if (!e.open) {
        const items = (relEx.includes(id) && doc.items?.[id]) || unitDone?.auto?.[id];
        if (items) {
          const list = Object.values(items);
          const nAns = list.filter((r) => filled(r.given)).length, nOk = list.filter((r) => r.ok).length;
          gain = nAns * XP.answer + nOk * XP.correct;
          add(ok, e.s, nOk); if (e.b) add(ok, `${e.s}.${e.b}`, nOk);
          add(answered, e.s, nAns);
          c.given += nAns;
        }
      } else {
        const fb = fbEx.includes(id) ? doc.feedback?.[id] : null;
        const marks = unitDone?.manual?.[id];
        if (fb) {
          const list = Object.values(fb).filter((f) => filled(f.text));
          if (e.w) {
            const n = list.reduce((a, f) => a + words(f.text), 0);
            gain = Math.round(XP.text * Math.min(1, n / e.w));
            const rev = Math.min(2, Number(doc.rev?.[id]) || 0);
            gain += rev * XP.revision;
            if (n) { texts += 1; wordCount += n; if (rev) revisions += 1; }
          } else gain = list.length * XP.openItem;
          c.given += list.length;
        } else if (marks) {
          const list = Object.values(marks).filter((m) => Number(m?.score) > 0);
          gain = e.w ? (list.length ? XP.text : 0) : list.length * XP.openItem;
          if (e.w && list.length) texts += 1;
          c.given += list.length;
        }
      }
      if (gain !== null) { c.checked += 1; earn(e.s, e.b, gain); }
      else if (given) {
        pendingTasks += 1;
        pending += e.open ? (e.w ? Math.round(XP.text * Math.min(1, Object.values(answers[id]).reduce((a, t) => a + words(t), 0) / e.w)) : given * XP.openItem)
          : given * (XP.answer + XP.correct);
      }
    }
    for (const s of u.sections || []) {
      if (s.status === "soon" || u.status === "soon" || !sec[s.id]) continue;
      const c = sec[s.id], key = `${u.id}/${s.id}`;
      const done = c.checked === c.total && c.given * 2 >= c.items;
      if (done) add(xp, "chapter", XP.chapter);
      chapters.push({ key, unit: u.id, watch: u.track === "watch", title: s.title, subtitle: s.subtitle || "", ...c, done, relic: chapterRelic(key) });
    }
  }

  // tests are bosses
  const bosses = [];
  for (const [key, t] of Object.entries(group.tests || {})) {
    const r = t?.released ? tests[key] : null;
    const won = !!r && r.max > 0 && r.score / r.max >= XP.bossPass;
    if (r) add(xp, "boss", r.score * XP.testPoint + (won ? XP.boss : 0));
    bosses.push({ key, title: t?.title || "Test", open: !!t?.open, score: r?.score ?? null, max: r?.max ?? null, won });
  }

  // speaking points and quests from the teacher
  const speech = { all: 0, fluency: 0, accuracy: 0 };
  for (const a of awards?.speech || []) {
    const n = Math.max(0, Number(a.n) || 0);
    speech.all += n; if (a.t in speech && a.t !== "all") speech[a.t] += n;
    earn("speech", a.t, n * XP.speech);
  }
  const quests = Object.entries(awards?.quests || {}).map(([id, q]) => ({ id, ...q })).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.at || 0) - (a.at || 0));
  for (const q of quests) if (q.done) add(xp, "quests", Math.max(0, Number(q.xp) || 0));

  // consistency
  const days = Object.entries(activity?.days || {}).map(([d, n]) => [Number(d), Number(n) || 0]).filter(([d, n]) => n > 0 && d <= today + 1).sort((a, b) => a[0] - b[0]);
  const byWeek = {};
  for (const [d, n] of days) { const w = (byWeek[weekNo(d)] ??= { days: 0, answers: 0 }); w.days += 1; w.answers += n; }
  const thisWeek = byWeek[weekNo(today)] || { days: 0, answers: 0 };
  const weekly = WEEKLY.map((q) => ({ ...q, value: thisWeek[q.id], times: Object.values(byWeek).filter((w) => w[q.id] >= q.target).length }));
  weekly.forEach((q) => add(xp, "flame", q.times * q.xp));
  const streak = weeksInARow(Object.keys(byWeek).map(Number).sort((a, b) => a - b), weekNo(today));
  for (const [n, bonus] of STREAKS) if (streak.best >= n) add(xp, "flame", bonus);

  const doneChapters = chapters.filter((c) => c.done);
  const metrics = { texts, words: wordCount, revisions, days: days.length, bestWeeks: streak.best, chapters: doneChapters.length,
    speech: speech.all, "speech:fluency": speech.fluency, "speech:accuracy": speech.accuracy };
  for (const t of TALENTS) if (t.metric.startsWith("ok:")) metrics[t.metric] = ok[t.metric.slice(3)] || 0;

  // talents: bonuses depend on the activity only, never on the level
  const ranks = {}, gains = {};
  let bonusXp = 0, bonusGold = 0, spent = 0;
  for (const t of TALENTS) {
    const saved = Number(hero?.ranks?.[t.key]);
    const r = Number.isInteger(saved) ? Math.max(0, Math.min(RANKS, saved)) : 0;
    ranks[t.key] = r; spent += r;
    gains[t.key] = Math.floor((xp[t.xp || t.gold] || 0) * t.rate * r);
    if (t.xp) bonusXp += gains[t.key]; else bonusGold += gains[t.key];
  }
  const base = Object.entries(xp).reduce((n, [k, v]) => n + (k.includes(".") ? 0 : v), 0);
  const total = base + bonusXp;
  const lv = levelOf(total);

  const bought = [...new Set(hero?.bought || [])].filter((k) => priceOf(k) > 0);
  const gold = Math.max(0, Math.floor(total / 2) + bonusGold - bought.reduce((n, k) => n + priceOf(k), 0));
  const episodes = doneChapters.filter((c) => c.watch).length;
  const owns = (key) => {
    const m = MOUNTS.find((x) => x.key === key), o = m || ITEM[key];
    return !!o && (o.level <= lv.level || bought.includes(key) || (!!m && episodes >= m.episodes));
  };
  const gear = {};
  for (const o of ITEMS) if (hero?.gear?.[o.slot] === o.j && owns(o.key)) gear[o.slot] = o.j;
  gear.scene ??= 0;
  const skills = SCHOOLS.map((s) => {
    const n = { writing: texts, speech: speech.all, flame: days.length }[s.id] ?? (ok[s.id] || 0);
    const plus = Object.entries(gear).reduce((a, [slot, j]) => { const b = ITEM[`${slot}:${j}`]?.bonus; return a + (b?.skill === s.id ? b.n : 0); }, 0);
    return { id: s.id, name: s.name, skill: s.skill, icon: s.icon, base: n, plus, xp: s.id === "flame" ? (xp.flame || 0) + (xp.chapter || 0) : xp[s.id] || 0,
      accuracy: answered[s.id] ? Math.round((100 * (ok[s.id] || 0)) / answered[s.id]) : null };
  });
  const portrait = Number.isInteger(hero?.portrait) && PORTRAIT_LEVELS[hero.portrait] <= lv.level ? hero.portrait : 0;
  return { hero: hero?.hero || "", xp: total, sources: xp, bonusXp, bonusGold, ...lv, gold, bought, owns, gear, skills, portrait,
    mount: MOUNTS.find((m) => m.key === hero?.mount && owns(m.key)) || null, episodes,
    ranks, gains, metrics, spent, points: Math.max(0, POINTS_PER_LEVEL * (lv.level - 1) - spent),
    chapters, bosses, quests, weekly, streak, days: days.length, speech, pending, pendingTasks };
}
export const priceOf = (key) => {
  const o = ITEM[key] || MOUNTS.find((m) => m.key === key);
  return o && o.level > 1 ? o.level * PRICE : 0;
};
export function talentState(h, t) {
  const rank = h.ranks[t.key], value = h.metrics[t.metric] || 0, goal = t.goals[Math.min(rank, RANKS - 1)];
  const parentOk = !t.parent || h.ranks[t.parent] > 0;
  return { rank, value, goal, full: rank >= RANKS, parentOk, can: rank < RANKS && h.points > 0 && parentOk && value >= goal };
}
