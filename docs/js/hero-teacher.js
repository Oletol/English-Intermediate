// "Heroes" in the Teacher's Edition: levels and talents of the group, speaking points and quests.
import { db, doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, serverTimestamp, arrayUnion } from "./fb.js?v=20261223d";
import { esc } from "./common.js?v=20261223d";
import { computeHero, gameIndex } from "./game.js?v=20261223d";
import { INDEX_V, HEROES, SCHOOLS, RELICS, XP } from "./game-config.js?v=20261223d";
import { portrait, questRow, talentsPage, characterPage } from "./hero-view.js?v=20261223d";

const HT = { key: "", at: 0, loading: false, error: "", rows: [], sel: "", focus: "" };
export const refreshHeroes = () => { HT.key = ""; };

// Units imported before the game (or before a change of its rules) get their exercise index here.
let indexing = false;
export async function ensureGameIndex(units) {
  if (indexing) return;
  indexing = true;
  try {
    for (const u of units) {
      if (u.status === "soon" || u.game?.v === INDEX_V) continue;
      const c = await getDoc(doc(db, "unitContent", u.id));
      if (c.exists()) await updateDoc(doc(db, "units", u.id), { game: gameIndex(u, c.data()) });
    }
  } catch (e) { console.warn("game index:", e); }
  indexing = false;
}

async function load(gid, students, group, units, done) {
  if (HT.loading) return;
  HT.loading = true; HT.error = "";
  const key = gid + "|" + students.map((s) => s.uid).join();
  try {
    const colls = ["exerciseResults", "submissions", "results", "testResults"];
    const snaps = await Promise.all(colls.map((c) => getDocs(query(collection(db, c), where("groupId", "==", gid)))));
    const by = (i, uid, field) => Object.fromEntries(snaps[i].docs.map((d) => d.data()).filter((d) => d.uid === uid).map((d) => [d[field], d]));
    HT.rows = await Promise.all(students.map(async (st) => {
      const [hero, awards, activity] = await Promise.all(["heroes", "heroAwards", "activity"].map(async (c) => {
        const s = await getDoc(doc(db, c, st.uid));
        return s.exists() ? s.data() : null;
      }));
      return { st, awards, h: computeHero({ units, group, exr: by(0, st.uid, "unitId"), subs: by(1, st.uid, "unitId"), results: by(2, st.uid, "unitId"), tests: by(3, st.uid, "testKey"), hero, awards, activity }) };
    }));
  } catch (e) {
    HT.rows = [];
    HT.error = e?.code === "permission-denied" ? "The database does not know the game yet: publish the new firestore.rules in the Firebase console (Firestore Database, Rules)." : e?.message || String(e);
  }
  HT.key = key; HT.at = Date.now(); HT.loading = false;
  done();
}

// the weakest of the skills measured in per cent (only with enough answers to judge)
function weakest(h) {
  const list = h.skills.filter((s) => s.accuracy !== null && s.base >= 5).sort((a, b) => a.accuracy - b.accuracy);
  return list.length > 1 && list[0].accuracy < 80 && list[0].accuracy < list.at(-1).accuracy ? list[0] : null;
}

export function viewHeroes({ gid, students, group, units, render, selected }) {
  if (!group) return `<div class="box">Create a group first.</div>`;
  const key = gid + "|" + students.map((s) => s.uid).join();
  if (HT.key !== key || Date.now() - HT.at > 60000) setTimeout(() => load(gid, students, group, units, render), 0);
  if (HT.error) return `<div class="box">${esc(HT.error)}</div>`;
  if (HT.key.split("|")[0] !== gid) return `<p class="muted">Loading…</p>`;
  if (!HT.rows.length) return `<div class="box">There are no students in this group yet.</div>`;
  HT.sel = HT.rows.some((r) => r.st.uid === selected) ? selected : HT.rows[0].st.uid;
  const rows = HT.rows.map(({ st, h }) => {
    const low = weakest(h);
    return `<tr><td><div class="th-name">${h.hero ? `<span class="th-face">${portrait(h.hero, h.portrait)}</span>` : ""}<span><b>${esc(st.name)}</b><br><span class="muted">${h.hero ? esc(HEROES[h.hero].title) : "No hero yet"}</span></span></div></td>
      <td class="num"><b>${h.level}</b><br><span class="muted">${h.xp} XP</span></td>
      ${h.skills.map((s) => `<td class="th-skill ${low?.id === s.id ? "th-low" : ""}">${s.base}${s.accuracy !== null ? ` · ${s.accuracy}%<div class="hbar"><i style="width:${s.accuracy}%"></i></div>` : ""}</td>`).join("")}
      <td><button class="btn small" data-act="hero-select" data-uid="${esc(st.uid)}">${HT.sel === st.uid ? "Selected" : "Select"}</button></td></tr>`;
  }).join("");
  const { st, h, awards } = HT.rows.find((r) => r.st.uid === HT.sel);
  const log = [...(awards?.speech || [])].sort((a, b) => b.at - a.at).slice(0, 8);
  return `<div style="overflow-x:auto"><table class="t"><tr><th>Student</th><th>Level</th>${SCHOOLS.map((s) => `<th title="${esc(s.name)}">${esc(s.skill)}</th>`).join("")}<th></th></tr>${rows}</table></div>
    <p class="muted">Correct answers and their share; for writing: texts, for consistency: days, for speaking: your points and finished discussions. The weakest skill is marked when it is below 80%. <button class="btn small" data-act="hero-refresh">Refresh</button></p>
    <div class="row" style="justify-content:space-between;margin-top:26px"><h3 style="margin:0">${esc(st.name)}</h3><a class="btn small" href="index.html?as=${encodeURIComponent(st.uid)}#hero/character">Open the student's page</a></div>
    ${h.hero ? `<div class="hero-app" style="margin:14px 0 18px">${characterPage(h, st.name, "", { readOnly: true })}</div>` : `<div class="box">${esc(st.name)} has not chosen a hero yet.</div>`}
    <div class="th-forms"><div class="box"><b>Speaking points</b><p class="muted">After a lesson: 1 point = ${XP.speech} XP for Silver Tongue. Discussions and speaking tasks marked as done: <b>${h.talks + h.talksWaiting}</b>${h.talksWaiting ? `, ${h.talksWaiting} of them will count when you check the exercise or set the date “Done in class”` : ""}.</p>
        <label>For<select id="sp-type"><option value="fluency">Fluency</option><option value="accuracy">Accuracy and pronunciation</option></select></label>
        <label>Points<select id="sp-n"><option>1</option><option selected>2</option><option>3</option></select></label>
        <label>Comment (the student does not see it on the page)<input id="sp-note" maxlength="200"></label>
        <button class="btn primary" data-act="hero-speech" data-uid="${esc(st.uid)}">Give points</button>
        ${log.map((a) => `<div class="muted" style="margin-top:8px">${new Date(a.at).toLocaleDateString("en-GB")} · ${esc(a.t)} +${Number(a.n)}${a.note ? ` · ${esc(a.note)}` : ""} <button class="btn small danger" data-act="hero-speech-del" data-uid="${esc(st.uid)}" data-id="${esc(a.id)}">Undo</button></div>`).join("")}</div>
      <div class="box"><b>New quest</b><p class="muted">Any task of yours, e.g. “Tell me about an episode in two minutes”.</p>
        <label>Quest<input id="q-title" maxlength="140"></label>
        <label>Reward, XP<input id="q-xp" type="number" min="5" max="300" step="5" value="40"></label>
        <label>Find for the treasury<select id="q-relic">${RELICS.map((r, i) => `<option value="${i}">${esc(r)}</option>`).join("")}</select></label>
        <button class="btn primary" data-act="hero-quest" data-uid="${esc(st.uid)}">Give the quest</button></div>
      <div class="box"><b>Hero</b><p class="muted">The student chooses a character once. You can allow a new choice; experience, talents and items stay.</p>
        <button class="btn danger" data-act="hero-reset" data-uid="${esc(st.uid)}" ${h.hero ? "" : "disabled"}>Allow a new choice</button></div></div>
    <div class="hero-app" style="margin-top:18px"><section class="parchment"><h2>Quests</h2>${h.quests.map((q) => questRow(q) + `<div style="padding:6px 0"><button class="gbtn" data-act="hero-quest-done" data-uid="${esc(st.uid)}" data-id="${esc(q.id)}">${q.done ? "Not done after all" : "Mark as done"}</button></div>`).join("") || `<p>No quests yet.</p>`}</section>
      <div style="height:14px"></div>${talentsPage(h, HT.focus, { readOnly: true })}</div>`;
}

export function heroHandlers(b, { guard, toast, render, students, select }) {
  const uid = b.dataset.uid, ref = () => doc(db, "heroAwards", uid);
  const awards = () => HT.rows.find((r) => r.st.uid === uid)?.awards;
  const reload = (msg) => { toast(msg); document.activeElement?.blur(); refreshHeroes(); render(true); };
  const val = (id) => document.querySelector(id)?.value.trim() || "";
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return {
    "hero-select": () => select(uid),
    "hero-refresh": () => { refreshHeroes(); render(true); },
    "hero-speech": () => guard(async () => {
      const a = { id: newId(), t: val("#sp-type"), n: Number(val("#sp-n")), note: val("#sp-note"), at: Date.now() };
      await setDoc(ref(), { uid, speech: arrayUnion(a), updatedAt: serverTimestamp() }, { merge: true });
      reload(`+${a.n} for speaking.`);
    }),
    "hero-speech-del": () => guard(async () => {
      if (!confirm("Take these speaking points back?")) return;
      const now = (await getDoc(ref())).data()?.speech || [];
      await updateDoc(ref(), { speech: now.filter((a) => a.id !== b.dataset.id), updatedAt: serverTimestamp() });
      reload("The points have been taken back.");
    }),
    "hero-quest": () => guard(async () => {
      const title = val("#q-title"), xp = Math.max(5, Math.min(300, Math.round(Number(val("#q-xp"))) || 40));
      if (!title) throw new Error("Please write what the student has to do.");
      await setDoc(ref(), { uid, quests: { ["q" + newId()]: { title, xp, relic: Number(val("#q-relic")), done: false, at: Date.now() } }, updatedAt: serverTimestamp() }, { merge: true });
      reload("The student can see the quest now.");
    }),
    "hero-quest-done": () => guard(async () => {
      const done = !awards()?.quests?.[b.dataset.id]?.done;
      await updateDoc(ref(), { [`quests.${b.dataset.id}.done`]: done, updatedAt: serverTimestamp() });
      reload(done ? "Quest completed." : "The quest is open again.");
    }),
    "hero-reset": () => guard(async () => {
      const name = students.find((s) => s.uid === uid)?.name || "the student";
      if (!confirm(`Let ${name} choose a character again?`)) return;
      await updateDoc(doc(db, "heroes", uid), { hero: "" });
      reload("The student can choose a new character.");
    }),
  };
}
export function heroTalentClick(e, render) {
  const t = e.target.closest('#view [data-hero="talent"]');
  if (t) { HT.focus = HT.focus === t.dataset.id ? "" : t.dataset.id; render(true); }
}
