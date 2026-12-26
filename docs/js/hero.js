// The hero of the student: live data, the page #hero/…, the card in the sidebar and the messages about new experience.
// If the game rules are not published in Firebase yet, the hero stays hidden and the course works as before.
import { db, doc, setDoc, updateDoc, onSnapshot, serverTimestamp } from "./fb.js?v=20261224j";
import { esc, subId, friendlyError, secOpenFor } from "./common.js?v=20261224j";
import { computeHero, gameIndex, dayNo, talentState, priceOf, canBuy, petGrows, sectionSkills, maxXp } from "./game.js?v=20261224j";
import { TALENTS, HEROES, ITEM, ROMAN, METRIC_WORDS } from "./game-config.js?v=20261224j";
import { talentIcon, rewardIcon, heroPageHTML, heroMini, heroChip, skillIcon, skillLine, goalLine, itemName, pickerHTML, HERO_TABS } from "./hero-view.js?v=20261226a";

const H = { uid: null, view: false, on: false, hero: undefined, awards: null, activity: undefined, exr: {}, subs: {}, results: {}, tests: {}, unsub: {}, src: null, change: () => {}, waiting: new Set() };
const ui = { slot: "", focus: "", shop: "head", picked: "" };

// src() returns { units, group, content }; view: the teacher is looking at the page, nothing is written
export function startHero(uid, src, change, view = false) {
  stopHero();
  Object.assign(H, { uid, src, change, view, on: true });
  const own = (coll, set) => {
    H.unsub[coll] = onSnapshot(doc(db, coll, uid), (s) => { set(s.exists() ? s.data() : null); changed(); },
      () => { if (coll === "heroes") { H.on = false; changed(); } else set(null); });
  };
  own("heroes", (d) => (H.hero = d));
  own("heroAwards", (d) => (H.awards = d));
  own("activity", (d) => (H.activity = d));
}
export function stopHero() {
  Object.values(H.unsub).forEach((u) => u());
  clearTimeout(seenTimer);
  Object.assign(H, { uid: null, on: false, hero: undefined, awards: null, activity: undefined, exr: {}, subs: {}, results: {}, tests: {}, unsub: {}, waiting: new Set() });
  ui.picked = ""; fresh.clear();
}
// one listener for each document with the student's work
export function syncHero() {
  if (!H.uid) return;
  const { units, group } = H.src();
  if (!group) return;
  const listen = (key, ref, store, id) => {
    if (H.unsub[key]) return;
    H.waiting.add(key);
    const set = (v) => { H.waiting.delete(key); store[id] = v; changed(); };
    H.unsub[key] = onSnapshot(ref, (s) => set(s.exists() ? s.data() : null), () => { set(null); H.unsub[key]?.(); delete H.unsub[key]; });
  };
  for (const u of units) {
    if (u.status === "soon") continue;
    const id = subId(u.id, H.uid);
    listen("exr:" + u.id, doc(db, "exerciseResults", id), H.exr, u.id);
    listen("sub:" + u.id, doc(db, "submissions", id), H.subs, u.id);
    if ((group.releasedUnits || []).includes(u.id)) listen("res:" + u.id, doc(db, "results", id), H.results, u.id);
  }
  for (const [k, t] of Object.entries(group.tests || {}))
    if (t?.released) listen("test:" + k, doc(db, "testResults", `${k}__${H.uid}`), H.tests, k);
}
let queued = false;
function changed() {
  if (queued) return;
  queued = true;
  setTimeout(() => { queued = false; if (H.uid) { H.change(); watchProgress(); } }, 0);
}

export const heroReady = () => H.on && H.hero !== undefined;
export function currentHero() {
  const { units, group, content } = H.src();
  // a unit imported before the game has no index yet: build it from the loaded unit
  const list = units.map((u) => (u.game || !content[u.id] ? u : { ...u, game: gameIndex(u, content[u.id]) }));
  const h = computeHero({ units: list, group: group || {}, exr: H.exr, subs: H.subs, results: H.results, tests: H.tests, hero: H.hero, awards: H.awards, activity: H.activity });
  const open = (c) => (group?.openUnits || []).includes(c.unit) && secOpenFor(group, units.find((u) => u.id === c.unit), c.key.split("/")[1]);
  h.chapters = h.chapters.map((c) => ({ ...c, open: open(c) }));
  return h;
}

// ------------------------------------------------------------------ sidebar and page
const hasHero = () => heroReady() && !!H.hero?.hero;
export function renderHeroChip(el) {
  el.hidden = !hasHero();
  if (!el.hidden) el.innerHTML = heroChip(currentHero());
}
const indexOf = (u) => { const c = H.src?.().content[u.id]; return u.game || (c ? gameIndex(u, c) : null); };
export function sectionIcon(u, s) {
  const main = hasHero() && s.status !== "soon" ? sectionSkills(indexOf(u), s.id)[0] : null;
  return main ? skillIcon(main[0]) : "";
}
// the line above each task of a page: goals(unit) gives a function (task id, homework date) -> html
export function taskGoals(u) {
  const ex = indexOf(u)?.ex || {}, xp = hasHero(), earned = xp ? currentHero().earned : {};
  return (id, homework) => (ex[id] ? goalLine(ex[id], { max: maxXp(ex[id]), earned: earned[`${u.id}/${id}`] ?? null, homework, xp }) : "");
}
// up to three talents that get at least a fifth of the tasks of the section
export function sectionLine(u, secId, href) {
  if (!hasHero()) return "";
  const list = sectionSkills(indexOf(u), secId), all = list.reduce((n, [, k]) => n + k, 0);
  const ids = list.filter(([, k], i) => !i || k * 5 >= all).slice(0, 3).map(([id]) => id);
  return ids.length ? skillLine(currentHero(), ids, href) : "";
}
export function renderHeroNav(el, on) {
  el.hidden = !heroReady();
  if (el.hidden) return;
  el.innerHTML = `<div class="sb-label">My Hero</div>` + (H.hero?.hero ? heroMini(currentHero(), on)
    : `<a class="hero-mini new ${on ? "on" : ""}" href="#hero"><span><b>Choose your hero</b><small>Your adventure starts here</small></span></a>`);
}
export function renderHeroPage(el, tab, name) {
  if (!H.on) { el.innerHTML = `<div class="locked-msg">The hero is not available yet.</div>`; return "My Hero"; }
  if (H.hero === undefined) { el.innerHTML = `<p class="muted">Loading…</p>`; return "My Hero"; }
  if (!H.hero?.hero) { el.innerHTML = `<div class="hero-app">${pickerHTML(ui.picked)}</div>`; return "Choose your hero"; }
  const t = HERO_TABS[tab] ? tab : "character";
  el.innerHTML = heroPageHTML(currentHero(), t, ui, name);
  return HERO_TABS[t];
}
export const heroInvite = () => (heroReady() && !H.hero?.hero
  ? `<div class="ub hero-invite"><span><b>Choose your hero</b> and collect experience, talents and gold for your work.</span><a class="btn primary" href="#hero">Choose</a></div>` : "");

const save = async (data) => {
  try { await updateDoc(doc(db, "heroes", H.uid), { ...data, updatedAt: serverTimestamp() }); } catch (e) { note(`Not saved: ${esc(friendlyError(e))}`); }
};
export function wireHero(root) {
  root.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-hero]");
    if (!b || b.disabled || !heroReady()) return;
    const act = b.dataset.hero, id = b.dataset.id;
    if (act === "pick") { ui.picked = id; return H.change(); }
    if (H.view && !["slot", "shop", "talent"].includes(act)) return note("<b>Student view</b><span>Only the student can change the hero.</span>");
    if (act === "choose") {
      if (!HEROES[ui.picked]) return;
      const name = HEROES[ui.picked].title;
      if (!confirm(`Begin as the ${name}? You choose your hero only once.`)) return;
      try {
        if (H.hero) await updateDoc(doc(db, "heroes", H.uid), { hero: ui.picked, updatedAt: serverTimestamp() });
        else await setDoc(doc(db, "heroes", H.uid), { uid: H.uid, hero: ui.picked, gear: {}, mount: "", bought: [], ranks: {}, portrait: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      } catch (err) { note(`Not saved: ${esc(friendlyError(err))}`); }
      return;
    }
    if (act === "slot") { ui.slot = id; return H.change(); }
    if (act === "shop") { ui.shop = id; return H.change(); }
    if (act === "talent") { ui.focus = ui.focus === id ? "" : id; return H.change(); }
    if (!H.hero?.hero) return;
    const h = currentHero();
    if (act === "wear" && h.owns(id)) {
      const o = ITEM[id], gear = { ...h.gear };
      if (gear[o.slot] === o.j && o.slot !== "scene") delete gear[o.slot]; else gear[o.slot] = o.j;
      return save({ gear });
    }
    if (act === "ride" && h.owns(id)) return save({ mount: h.mount?.key === id ? "" : id });
    if (act === "portrait") return save({ portrait: Number(id) });
    if (act === "buy") {
      const cost = priceOf(id);
      if (!canBuy(h, id) || !confirm(`Buy for ✦ ${cost}? You will have ✦ ${h.gold - cost} left.`)) return;
      return save({ bought: [...h.bought, id] });
    }
    if (act === "learn") {
      const t = TALENTS.find((x) => x.key === id);
      if (t && talentState(h, t).can) return save({ ranks: { ...h.ranks, [id]: h.ranks[id] + 1 } });
    }
    if (act === "reset-talents" && confirm("Take back all talent points? The bonuses of the talents will stop, so your level may go down until you learn them again.")) return save({ ranks: {} });
  });
}

// ------------------------------------------------------------------ messages: experience and levels
function note(html, big = false, ms = big ? 9000 : 4500) {
  document.querySelector(".hero-toast")?.remove();
  const el = document.createElement("div");
  el.className = `hero-toast ${big ? "big" : ""}`; el.setAttribute("role", "status"); el.innerHTML = html;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
let seenTimer = null;
// the talent that has moved and is the closest to its next rank: "4 more exercises to Rune Craft II", with its picture
function nextRank(h, old) {
  if (!old) return { text: "" };
  const list = TALENTS.filter((t) => (h.metrics[t.metric] || 0) > (old[t.metric] || 0)).map((t) => ({ t, s: talentState(h, t) })).filter(({ s }) => !s.full && s.parentOk);
  const name = ({ t, s }) => `${esc(t.name)} ${ROMAN[s.rank + 1]}`;
  const ready = list.find(({ t, s }) => s.can && (old[t.metric] || 0) < s.goal && s.value >= s.goal);
  if (ready) return { text: `${name(ready)} is open: you can learn it`, icon: rewardIcon("talent") };
  const near = list.filter(({ s }) => !s.open).sort((a, b) => b.s.value / b.s.goal - a.s.value / a.s.goal)[0];
  if (!near) return { text: "" };
  const n = near.s.goal - near.s.value;
  return { text: `${n} more ${METRIC_WORDS[near.t.metric.split(":")[0]][n === 1 ? 0 : 1]} to ${name(near)}`, icon: talentIcon(near.t.icon) };
}
// wait until all the documents have arrived: a half-loaded hero must not look like a change
function watchProgress() {
  clearTimeout(seenTimer);
  seenTimer = setTimeout(() => {
    if (document.hidden) return;      // the message waits until the student looks at the page
    if (H.view || !heroReady() || !H.hero?.hero || H.waiting.size || H.activity === undefined) return;
    const h = currentHero(), key = `hero:${H.uid}`;
    const wins = [...h.bosses.filter((b) => b.won).map((b) => ({ id: "b:" + b.unit, icon: "talent", text: "Unit test won: you get a talent point" })),
      ...h.quests.filter((q) => q.done).map((q) => ({ id: "q:" + q.id, icon: "quest", text: `Quest completed: ${esc(q.title)}` })),
      ...h.chapters.filter((c) => c.done).map((c) => ({ id: "c:" + c.key, icon: "open", text: `Chapter complete: ${esc(c.title)}` }))];
    const won = wins.map((w) => w.id);
    let old = null;
    try { old = JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify({ xp: h.xp, level: h.level, metrics: h.metrics, won })); } catch { return; }
    if (!old) return;
    const talent = nextRank(h, old.metrics), win = old.won && wins.find((w) => !old.won.includes(w.id));
    const pet = ITEM[`friend:${h.gear.friend}`], grew = pet && old.level < petGrows(pet) && h.level >= petGrows(pet);
    const lines = [win?.text, grew && `Your ${pet.name.toLowerCase()} has grown up. Meet your ${itemName(pet, h).toLowerCase()}!`, talent.text].filter(Boolean).map((x) => `<span>${x}</span>`).join("");
    if (h.level > old.level) note(`${rewardIcon("level", h.level)}<b>Level ${h.level}!</b><span>+${h.xp - old.xp} XP · a talent point and new things in the shop</span>${lines}<a href="#hero/talents">Open the talent tree</a>`, true);
    else if (h.xp > old.xp) note(`${win ? rewardIcon(win.icon) : talent.icon || ""}<b>+${h.xp - old.xp} XP</b>${lines || `<span>${h.need - h.into} XP to level ${h.level + 1}</span>`}`, false, 8000);
  }, 700);
}

document.addEventListener("visibilitychange", () => { if (!document.hidden && H.uid) watchProgress(); });

// ------------------------------------------------------------------ activity: new answers per day
const fresh = new Set();
export function countAnswer(unit, ex, item, before, after) {
  const was = String(before ?? "").trim() !== "", is = String(after ?? "").trim() !== "";
  const k = `${unit}/${ex}/${item}`;
  if (is && !was) fresh.add(k); else if (!is) fresh.delete(k);
}
// To save on writes, answers are sent in portions: the first of the day at once, then five at a time
// or when the student leaves the page.
export async function saveActivity(force = false) {
  if (H.view || !H.on || H.activity === undefined || !fresh.size) return;
  const day = String(dayNo()), now = Number(H.activity?.days?.[day]) || 0;
  if (now && fresh.size < 5 && !force) return;
  const n = Math.min(500, now + fresh.size);
  fresh.clear();
  if (n === now) return;
  await setDoc(doc(db, "activity", H.uid), { uid: H.uid, days: { [day]: n }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}
