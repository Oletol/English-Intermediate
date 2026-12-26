// Teacher's Edition: unit preview with keys, unit access per group, releasing results,
// manual assessment of open answers, analytics, content import, groups and students.
import {
  auth, db, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut,
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, collection, query, where, orderBy,
  writeBatch, arrayUnion, arrayRemove, serverTimestamp,
} from "./fb.js?v=20261224j";
import { COURSE_TITLE } from "./firebase-config.js?v=20261224j";
import {
  esc, renderBlocks, renderExercise, exercisesOf, isAuto, gradeAuto, buildResult, keyText, norm,
  fmtTime, friendlyError, authFormHTML, wireAuthForm, subId, KIND_LABEL, isTeacherChecked, gradeExercise, wireFlashcards, isManual,
  ICON, isWatch, unitNo, unitLabel, secCode, secOpenFor, bySection, secSoon, readInput, countWords,
  currentExercises, hasAnswers, talksOf, talkDone, shortDay, keepOpen,
} from "./common.js?v=20261224j";
import { initShell, renderUnitNav, wireUnitNav } from "./shell.js?v=20261224j";
import { loadVocab, grammarCheck, vocabProfile, taskVocabulary, textLevel, unitGrammar, grammarUsed, GRAMMAR, feedbackHTML, sleep } from "./writing.js?v=20261224j";
import { aiCheck, aiReady, aiSettings, saveAiSettings, endpoint, PROVIDERS, listModels, testAi } from "./ai-check.js?v=20261224j";
import "./speaking.js?v=20261224j";
import { metricsLine } from "./transcribe.js?v=20261224j";
import { startHero, stopHero, syncHero, sectionIcon, sectionLine, taskGoals } from "./hero.js?v=20261226a";
import { gameIndex } from "./game.js?v=20261224j";
import { viewHeroes, heroHandlers, heroTalentClick, refreshHeroes, ensureGameIndex } from "./hero-teacher.js?v=20261226a";

const $ = (s) => document.querySelector(s);
const ls = {
  get: (k, d) => { try { return localStorage.getItem("t:" + k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("t:" + k, v); } catch {} },
};
const T = {
  user: null, groups: [], units: [], users: [], usersLoaded: false,
  gid: ls.get("gid", ""), unitId: ls.get("unit", ""),
  students: [], subs: [], results: {}, exr: {},
  unitData: {},          // unitId -> {content, keys, notes}
  selected: null,        // student uid opened in "Student work"
  includeDrafts: false,
  groupFilter: null,
  showCorrect: ls.get("showCorrect", "1") === "1",
  tests: [], testsLoaded: false, testSel: null, attempts: [], testRes: {}, testContent: {},
  unsub: [], ctxUnsub: [],
  practice: {},          // "<uid or me>|<unitId>" -> {exId: {itemId: value}}: what the teacher types in the unit (this tab only, never saved)
  unitViewKey: "",
  heroOf: "",            // the student whose hero is followed on the unit pages
};

const TOOLS = [
  { id: "access", icon: ICON.unlock, title: "Access & results", sub: "Open units, release results" },
  { id: "works", icon: ICON.edit, title: "Student work", sub: "Answers, open-answer marking" },
  { id: "tests", icon: ICON.clock, title: "Tests", sub: "Timed tests: open, watch, check" },
  { id: "checker", icon: ICON.tools, title: "Writing check", sub: "LanguageTool or AI (Groq), the key" },
  { id: "stats", icon: ICON.chart, title: "Analytics", sub: "Difficult questions, heat map" },
  { id: "heroes", icon: ICON.star, title: "Heroes", sub: "Levels, talents, speaking points, quests" },
  { id: "dates", icon: ICON.calendar, title: "Lesson dates", sub: "Done in class, set as homework" },
  { id: "groups", icon: ICON.users, title: "Groups & students", sub: "Group codes, moving and removing students" },
  { id: "content", icon: ICON.box, title: "Course content", sub: "Import units and keys" },
];

document.title = `Teacher's Edition · ${COURSE_TITLE}`;
document.querySelectorAll("[data-course-title]").forEach((el) => (el.textContent = COURSE_TITLE));
initShell();
wireFlashcards();
wireUnitNav($("#unit-nav"), () => renderNav());
wireUnitNav($("#watch-nav"), () => renderNav());

function toast(t, ms = 3500) {
  const el = document.createElement("div");
  el.className = "toast"; el.textContent = t;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
async function guard(fn) {
  try { T.lastError = ""; return await fn(); } catch (e) { console.error(e); T.lastError = friendlyError(e); toast("Error: " + T.lastError, 6000); }
}

// ------------------------------------------------------------------ auth
$("#auth-screen").innerHTML = authFormHTML({ eyebrow: COURSE_TITLE, title: "Teacher's Edition", allowRegister: false, teacher: true });
wireAuthForm($("#auth-screen"), {
  async login(f) { await signInWithEmailAndPassword(auth, f.email.trim(), f.password); },
  async reset(f) { await sendPasswordResetEmail(auth, f.email.trim()); return "We have sent you a link to reset your password."; },
});
$("#logout").addEventListener("click", () => signOut(auth));
$("#logout2").addEventListener("click", (e) => { e.preventDefault(); signOut(auth); });

onAuthStateChanged(auth, async (user) => {
  T.unsub.forEach((u) => u()); T.unsub = [];
  T.ctxUnsub.forEach((u) => u()); T.ctxUnsub = []; ctxKey = "";
  stopHero(); T.heroOf = "";
  T.user = user;
  $("#boot").hidden = true;
  $("#auth-screen").hidden = !!user;
  $("#app").hidden = true; $("#denied").hidden = true;
  if (!user) return;
  const t = await getDoc(doc(db, "teachers", user.uid)).catch(() => null);
  if (!t?.exists()) { $("#denied").hidden = false; return; }
  $("#app").hidden = false;
  $("#me-email").textContent = user.email;

  T.unsub.push(onSnapshot(collection(db, "groups"), (snap) => {
    T.groups = snap.docs.map((d) => ({ id: d.id, openUnits: [], releasedUnits: [], releasedEx: {}, feedbackEx: {}, openSections: {}, stepUnits: [], tests: {}, ...d.data() }))
      .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
    if (!T.groups.find((g) => g.id === T.gid)) T.gid = T.groups[0]?.id || "";
    fillCtx(); subscribeCtx(); render();
  }));
  T.unsub.push(onSnapshot(query(collection(db, "units"), orderBy("order")), (snap) => {
    T.units = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (!T.units.find((u) => u.id === T.unitId)) T.unitId = (T.units.find((u) => u.status !== "soon") || T.units[0])?.id || "";
    ensureGameIndex(T.units);
    fillCtx(); subscribeCtx(); render();
  }));
});

// ------------------------------------------------------------------ context: group + unit
function fillCtx() {
  $("#ctx-group").innerHTML = T.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === T.gid ? "selected" : ""}>${esc(g.name || g.id)}</option>`).join("") || `<option value="">no groups yet</option>`;
  $("#ctx-unit").innerHTML = T.units.map((u, i) => `<option value="${esc(u.id)}" ${u.id === T.unitId ? "selected" : ""}>${esc(unitLabel(u, T.units))}</option>`).join("") || `<option value="">no units yet</option>`;
}
$("#ctx-group").addEventListener("change", (e) => { T.gid = e.target.value; ls.set("gid", T.gid); T.selected = null; subscribeCtx(); render(); });
$("#ctx-unit").addEventListener("change", (e) => setUnit(e.target.value));
// the student whose answers, hero and Student view are shown now
$("#ctx-student").addEventListener("change", (e) => { e.target.blur(); setStudent(e.target.value); });
function setStudent(uid) { ls.set("view:" + T.gid, uid); render(true); }
function fillStudent() {
  const who = viewWho(), r = route();
  $("#ctx-student").innerHTML = T.students.map((s) => `<option value="${esc(s.uid)}" ${s.uid === who ? "selected" : ""}>${esc(s.name)}</option>`).join("")
    + (who === "me" ? `<option value="me" selected>${T.students.length ? "not chosen" : "no students yet"}</option>` : "");
  $("#student-view").href = who === "me" ? "index.html"
    : `index.html?as=${encodeURIComponent(who)}${r.unit ? location.hash : r.tool === "heroes" ? "#hero/character" : ""}`;
}
function setUnit(id) {
  if (!id || id === T.unitId) return;
  T.unitId = id; ls.set("unit", id); T.selected = null;
  $("#ctx-unit").value = id;
  subscribeCtx(); render();
}

let ctxKey = "";
function subscribeCtx() {
  const key = T.gid + "|" + T.unitId;
  if (key === ctxKey) return;
  ctxKey = key;
  T.ctxUnsub.forEach((u) => u()); T.ctxUnsub = [];
  T.students = []; T.subs = []; T.results = {};
  if (!T.gid) return;
  // students of the group, their work and results — all in real time
  T.ctxUnsub.push(onSnapshot(query(collection(db, "users"), where("groupId", "==", T.gid)), (snap) => {
    T.students = snap.docs.map((d) => ({ uid: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
    render();
  }));
  if (!T.unitId) return;
  loadUnitData(T.unitId).then(render);
  T.ctxUnsub.push(onSnapshot(query(collection(db, "submissions"), where("groupId", "==", T.gid), where("unitId", "==", T.unitId)), (snap) => {
    T.subs = snap.docs.map((d) => d.data());
    render();
  }));
  T.ctxUnsub.push(onSnapshot(query(collection(db, "exerciseResults"), where("groupId", "==", T.gid), where("unitId", "==", T.unitId)), (snap) => {
    T.exr = Object.fromEntries(snap.docs.map((d) => [d.data().uid, d.data()]));
    render();
  }));
  T.ctxUnsub.push(onSnapshot(query(collection(db, "results"), where("groupId", "==", T.gid), where("unitId", "==", T.unitId)), (snap) => {
    T.results = Object.fromEntries(snap.docs.map((d) => [d.data().uid, d.data()]));
    render();
  }));
}

async function loadUnitData(unitId, force = false) {
  if (T.unitData[unitId] && !force) return T.unitData[unitId];
  const [c, k] = await Promise.all([getDoc(doc(db, "unitContent", unitId)), getDoc(doc(db, "answerKeys", unitId))]);
  T.unitData[unitId] = {
    content: c.exists() ? c.data() : null,
    keys: k.exists() ? k.data().exercises || {} : {},
    notes: k.exists() ? k.data().notes || {} : {},
  };
  return T.unitData[unitId];
}

// ------------------------------------------------------------------ routing & sidebar
// #tools/<id>  — teaching tools;  #<unitId>/<sectionId> — unit with keys and notes
function route() {
  const [a, b] = location.hash.replace(/^#/, "").split("/");
  if (!a || a === "tools") return { tool: TOOLS.find((t) => t.id === b)?.id || "access" };
  return { unit: a, section: b || null };
}
window.addEventListener("hashchange", () => {
  const r = route();
  if (r.tool === "heroes") refreshHeroes();
  if (r.unit) setUnit(r.unit);
  T.selected = r.tool === "works" ? T.selected : null;
  render(true);
  window.scrollTo(0, 0);
});

const group = () => T.groups.find((g) => g.id === T.gid);
const unit = () => T.units.find((u) => u.id === T.unitId);
const unitNum = (u) => unitNo(u, T.units);
const unitLbl = (u) => unitLabel(u, T.units);
const secNo = (u, k) => secCode(u, T.units, k);

const nOpenSecs = (g, u) => (g.openUnits.includes(u.id) ? (u.sections || []).filter((s) => secOpenFor(g, u, s.id)).length : 0);

function renderNav() {
  const r = route();
  $("#tool-nav").innerHTML = TOOLS.map((t) => `<a class="sb-item ${r.tool === t.id ? "on" : ""}" href="#tools/${t.id}">
      <span class="ic">${t.icon}</span><span class="t">${t.title}<span class="s">${t.sub}</span></span></a>`).join("");
  const g = group();
  const watch = T.units.filter(isWatch);
  $("#watch-nav-wrap").hidden = !watch.length;
  const unitState = (u) => {
      if (u.status === "soon") return { locked: false, note: "Coming soon", noteClass: "lock" };
      if (!g) return { locked: false, note: "" };
      if (g.releasedUnits.includes(u.id)) return { locked: false, note: `✓ Results released · ${esc(g.name)}`, noteClass: "good" };
      if (bySection(g, u)) {
        const nOpen = nOpenSecs(g, u);
        return nOpen ? { locked: false, note: `${nOpen} of ${(u.sections || []).length} open for ${esc(g.name)}`, noteClass: "good" }
                     : { locked: false, note: `Closed for ${esc(g.name)}`, noteClass: "lock" };
      }
      if (g.openUnits.includes(u.id)) return { locked: false, note: `Open for ${esc(g.name)}`, noteClass: "good" };
      return { locked: false, note: `Closed for ${esc(g.name)}`, noteClass: "lock" };
  };
  renderUnitNav($("#unit-nav"), { units: T.units.filter((u) => !isWatch(u)), route: { unit: r.unit, section: r.section }, num: unitNum,
    empty: `No units yet. Import the course file in <a href="#tools/content">Course content</a>.`, state: unitState, secIcon: sectionIcon });
  renderUnitNav($("#watch-nav"), { units: watch, route: { unit: r.unit, section: r.section }, num: unitNum, state: unitState,
    secNum: (u, k) => secNo(u, k), secIcon: sectionIcon });
}

function render(force = false) {
  if (!T.user || $("#app").hidden) return;
  followHero(); renderNav(); fillStudent();
  const r = route();
  // A unit page already on the screen is not drawn again while the student types: only the answers
  // in the fields are refreshed, so the teacher's own typing, audio and flashcards stay as they are.
  if (!force && r.unit && r.unit === T.unitId && T.unitViewKey && T.unitViewKey === unitViewKey(r)) { patchUnit(); paintGoals(); return; }
  // do not re-render while the teacher is typing a mark, comment, JSON or an answer
  const a = document.activeElement;
  if (!force && a && $("#view").contains(a) && a.matches(".ai-box input,.ai-box select,.ai-box textarea,.g-score,.g-comment,textarea.json,input[type=text],input:not([type]),[data-item],.th-forms input,.th-forms select")) return;
  if (r.unit && r.unit !== T.unitId && T.units.some((u) => u.id === r.unit)) { setUnit(r.unit); return; }
  $("#wrap").classList.toggle("wide", !!r.tool && r.tool !== "content");
  T.unitViewKey = "";
  if (r.unit) {
    const draw = () => { $("#view").innerHTML = viewUnit(r); }, page = `${r.unit}/${r.section}`;
    // the same page after a check or a new date: the opened rules stay open
    if ($("#view").dataset.page === page) keepOpen($("#view"), draw); else draw();
    $("#view").dataset.page = page;
    T.unitViewKey = unitViewKey(r); paintGoals(); return;
  }
  $("#view").dataset.page = "";
  const tool = TOOLS.find((t) => t.id === r.tool);
  $("#crumb").innerHTML = `<b>Teaching tools</b> &middot; ${tool.title}`;
  const views = { access: viewAccess, works: viewWorks, tests: viewTests, stats: viewStats, content: viewContent, groups: viewGroups, dates: viewDates, checker: viewChecker,
    heroes: () => pageHead("Teaching tools", "Heroes", group() ? `Group ${esc(group().name)}` : "") + viewHeroes({ gid: T.gid, students: T.students, group: group(), units: T.units, render, selected: viewWho() }) };
  const h = views[r.tool]();
  // the tests page is refreshed every few seconds: nothing new, nothing redrawn (a recording may be playing)
  if (!force && r.tool === "tests" && T.testsHtml === h && $("#test-keys")) return;
  T.testsHtml = h;
  $("#view").innerHTML = h;
}

const pageHead = (eyebrow, title, lead = "", extra = "") =>
  `<header class="page-h"><div class="pe">${eyebrow}</div><h2>${title}</h2>${lead ? `<p class="pl">${lead}</p>` : ""}${extra}</header>`;

// ================================================================== Unit with keys
function viewUnit(r) {
  const u = T.units.find((x) => x.id === r.unit);
  if (!u) return pageHead("Unit", "Unit not found");
  const n = unitNum(u);
  $("#crumb").innerHTML = `<b>${esc(unitLbl(u))}</b> &middot; ${esc(u.title)}`;
  const g = group();
  const bar = g && u.status !== "soon" ? accessBar(u, g, r.section || u.sections?.[0]?.id) : "";
  if (u.status === "soon") return pageHead(esc(unitLbl(u)), esc(u.title)) + `<div class="locked-msg"><span class="big">${ICON.tools}</span>This unit is still being prepared. Import its content in <a href="#tools/content">Course content</a>.</div>`;
  const d = T.unitData[u.id];
  if (!d) { loadUnitData(u.id).then(() => render(true)); return `<p class="muted">Loading…</p>`; }
  if (!d.content) return pageHead(esc(unitLbl(u)), esc(u.title)) + `<div class="locked-msg">This unit has no content yet.</div>`;
  const secs = d.content.sections;
  const sec = secs.find((s) => s.id === r.section) || secs[0];
  const i = secs.indexOf(sec);
  const meta = (u.sections || []).find((s) => s.id === sec.id) || {};
  $("#crumb").innerHTML = `<b>${esc(unitLbl(u))}</b> &middot; ${secNo(u, i + 1)} ${esc(sec.title)}`;
  const blocks = [...sec.blocks];
  for (const note of [...(d.notes[sec.id] || [])].reverse()) blocks.splice(note.at, 0, { type: "teacher-note", html: note.html });
  const prev = secs[i - 1], next = secs[i + 1];
  if (meta.status === "soon") return pageHead(`${esc(unitLbl(u))} &middot; ${secNo(u, i + 1)}`, esc(sec.title), esc(meta.subtitle || ""))
    + `<div class="locked-msg"><span class="big">${ICON.tools}</span>This part is still being prepared. Students cannot open it yet.</div>`;
  return bar + viewBar(u) + (g && blocks.some((x) => x.type === "exercise") ? pageDates(u, sec) : "") + pageHead(`${esc(unitLbl(u))} &middot; ${secNo(u, i + 1)}`, esc(sec.title), esc(meta.subtitle || sec.subtitle || ""),
      `<div id="sec-talents" data-unit="${esc(u.id)}" data-sec="${esc(sec.id)}"></div>`)
    + renderBlocks(blocks, (ex) => ({
      key: d.keys[ex.id] || {}, readOnly: false,
      answers: shownAnswers(u.id, ex.id), speech: shownAnswers(u.id, "_speech")[ex.id], auto: marksFor(ex, shownAnswers(u.id, ex.id), d.keys[ex.id]), noScore: true,
      itemExtra: studentFeedback(u.id, ex.id),
      tag: ex.check === "teacher" ? (isManual(ex) ? "Writing check by the teacher" : "Checked by the teacher") : "",
      before: (!g ? "" : ex.check !== "teacher" ? `<div class="ex-bar">${exDates(u, ex, g)}</div>` : isManual(ex) ? writingBar(u, ex, g) : exerciseBar(u, ex, g)) + (ex.old ? "" : goalSlot(ex.id)),
    }), secNo(u, i + 1), {
      oldNote: "These exercises have been replaced by harder ones. A student sees one of them only if they have already answered it. They are not counted in the statistics.",
      talk: (b) => ({ before: (g && b.task ? `<div class="ex-bar">${exDates(u, b, g)}</div>` : "") + (b.for ? "" : goalSlot(b.id)), foot: g ? `<span data-talk="${esc(b.id)}">${talkWho(b.id)}</span>` : "" }),
    })
    + `<nav class="pager">
      ${prev ? `<a class="pg" href="#${u.id}/${prev.id}"><span class="d">Previous</span><span class="t">${secNo(u, i)} ${esc(prev.title)}</span></a>` : ""}
      ${next ? `<a class="pg next" href="#${u.id}/${next.id}"><span class="d">Next</span><span class="t">${secNo(u, i + 2)} ${esc(next.title)}</span></a>` : ""}
    </nav>`;
}


// ------------------------------------------------------------------ the game lines of the chosen student
// The same lines as on the student's page: talents under the title; talent, experience and homework above a task.
// hero.js listens to this student's documents (view = true: nothing is written).
function followHero() {
  const who = viewWho(), uid = who === "me" ? "" : who;
  if (uid !== T.heroOf) {
    T.heroOf = uid;
    stopHero();
    if (uid) startHero(uid, () => ({ units: T.units, group: group(), content: Object.fromEntries(Object.entries(T.unitData).map(([id, d]) => [id, d.content])) }), () => { renderNav(); paintGoals(); }, true);
  }
  if (uid) syncHero();
}
const goalSlot = (id) => `<div class="goal" data-goal="${esc(id)}"></div>`;
function paintGoals() {
  const el = $("#sec-talents"), u = el && T.units.find((x) => x.id === el.dataset.unit);
  if (!u) return;
  const put = (n, h) => { if (n.dataset.h !== h) { n.innerHTML = h; n.dataset.h = h; } };
  put(el, sectionLine(u, el.dataset.sec, "#tools/heroes"));
  const goal = taskGoals(u), dates = group()?.dates?.[u.id] || {};
  for (const n of document.querySelectorAll("#view [data-goal]")) {
    const d = dates[n.dataset.goal] || {};
    put(n, goal(n.dataset.goal, d.set && !d.done ? shortDay(d.set) : ""));
  }
}

// who has marked the questions for discussion as done
function talkWho(id) {
  return T.students.map((s) => {
    const d = talkDone(T.subs.find((x) => x.uid === s.uid)?.answers, id);
    return `<span class="pill ${d ? "on" : "off"}">${esc(s.name)}: ${d ? `done ${shortDay(d)}` : "not done"}</span>`;
  }).join(" ") || `<span class="muted">There are no students in this group yet.</span>`;
}

// ------------------------------------------------------------------ the student's answers inside the unit
// Individual lessons: the fields show the answers of the chosen student (drafts included) and update live.
// Every field and dropdown is active; what the teacher types stays on this page (T.practice), is never saved
// and the student does not see it.
function viewWho() {
  const v = ls.get("view:" + T.gid, "");
  if (v === "me") return "me";
  if (T.students.some((s) => s.uid === v)) return v;
  return T.students[0]?.uid || "me";
}
const practiceKey = (unitId) => viewWho() + "|" + unitId;
function shownAnswers(unitId, exId) {
  const who = viewWho();
  const sub = who === "me" ? null : T.subs.find((s) => s.uid === who);
  return { ...(sub?.answers?.[exId] || {}), ...(T.practice[practiceKey(unitId)]?.[exId] || {}) };
}
// the writing feedback the chosen student sees under the text (nothing while it is hidden from the group)
function studentFeedback(unitId, exId) {
  const r = T.exr?.[viewWho()], fb = r?.feedback?.[exId];
  if (!fb || r.unitId !== unitId || !(group()?.feedbackEx?.[unitId] || []).includes(exId)) return null;
  return (itemId) => feedbackHTML(fb[itemId], { checkedAt: fmtTime(r.feedbackAt?.[exId]), teacher: true });
}
// green / red for the items that have an answer (the key is shown next to them anyway)
function marksFor(ex, answers, key) {
  if (!isAuto(ex)) return undefined;
  const r = gradeExercise(ex, answers, key || {}).items, out = {};
  for (const [id, v] of Object.entries(r)) if (String(v.given ?? "").trim()) out[id] = { ...v, correct: "" };
  return out;
}
function viewStatus() {
  const who = viewWho();
  if (who === "me") return `<span class="pill off">your own answers</span>`;
  const s = T.subs.find((x) => x.uid === who);
  if (!s) return `<span class="pill off">not started</span>`;
  if (s.status === "submitted") return `<span class="pill on">submitted</span> <span class="muted">${fmtTime(s.submittedAt)}</span>`;
  return `<span class="pill warn">${s.returnedAt ? "returned" : "draft"}</span> <span class="muted">last change ${fmtTime(s.updatedAt)}</span>`;
}
function viewBar(u) {
  const who = viewWho();
  const opts = T.students.map((s) => `<option value="${esc(s.uid)}" ${s.uid === who ? "selected" : ""}>${esc(s.name)}</option>`).join("")
    + `<option value="me" ${who === "me" ? "selected" : ""}>Only my own answers</option>`;
  const mine = Object.keys(T.practice[practiceKey(u.id)] || {}).length > 0;
  return `<div class="ub view-bar"><span>Answers shown: <select id="view-who" class="gap">${opts}</select> <span data-vs>${viewStatus()}</span></span>
      <span class="row"><button class="btn small" data-act="practice-clear" data-unit="${esc(u.id)}" ${mine ? "" : "hidden"}>${who === "me" ? "Clear my answers" : "Back to the student's answers"}</button></span></div>
    <p class="muted tip">${who === "me"
      ? "You can type and choose answers here, as a student does: nothing is saved or sent to the students."
      : "The fields show the student's answers (the draft too) and change live while the student works. Green – right, red – wrong. You can type and choose in any field: your changes stay on this page only, they are not saved and the student does not see them."}</p>`;
}
function unitViewKey(r) {
  const u = T.units.find((x) => x.id === r.unit), g = group(), d = T.unitData[r.unit];
  if (!u || !d?.content) return "";
  const who = viewWho();
  return JSON.stringify([u.id, r.section || "", T.gid, u.status, (u.sections || []).map((s) => s.status || ""), who,
    T.students.map((s) => s.uid + ":" + s.name), !!g?.openUnits?.includes(u.id), !!g?.releasedUnits?.includes(u.id),
    g?.releasedEx?.[u.id] || [], g?.feedbackEx?.[u.id] || [], g?.openSections?.[u.id] || [], bySection(g, u),
    T.exr?.[who]?.unitId === u.id ? T.exr[who].feedbackAt || {} : {}]);
}
function patchUnit() {
  const d = T.unitData[T.unitId];
  if (!d?.content) return;
  const byId = Object.fromEntries(exercisesOf(d.content).map((ex) => [ex.id, ex]));
  const vs = document.querySelector("#view [data-vs]");
  if (vs) vs.innerHTML = viewStatus();
  const clr = document.querySelector('#view [data-act="practice-clear"]');
  if (clr) clr.hidden = !Object.keys(T.practice[practiceKey(T.unitId)] || {}).length;
  const dates = group()?.dates?.[T.unitId] || {};
  document.querySelectorAll("#view input[data-date]").forEach((el) => {
    const v = dates[el.dataset.dex]?.[el.dataset.date] || "";
    if (el !== document.activeElement && el.value !== v) el.value = v;
  });
  document.querySelectorAll("#view [data-talk]").forEach((el) => { const h = talkWho(el.dataset.talk); if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } });
  document.querySelectorAll('#view input[data-ex="_speech"]').forEach((el) => {
    const v = String(shownAnswers(T.unitId, "_speech")[el.dataset.item] ?? "");
    if (el.value === v) return;
    el.value = v;
    let line = "";
    try { line = v ? metricsLine(JSON.parse(v)) : ""; } catch {}
    const out = document.querySelector(`#view [data-sp-line="${CSS.escape(el.dataset.item)}"]`);
    if (out) out.textContent = line;
  });
  const cache = {};
  const of = (exId) => (cache[exId] ??= (() => { const a = shownAnswers(T.unitId, exId); return { a, m: marksFor(byId[exId], a, d.keys[exId]) || {} }; })());
  document.querySelectorAll("#view [data-ex][data-item]").forEach((el) => {
    if (el.matches(".g-score,.g-comment") || !byId[el.dataset.ex]) return;
    const { a, m } = of(el.dataset.ex);
    const id = el.dataset.item, val = String(a[id] ?? ""), r = m[id];
    const focused = el === document.activeElement;
    if (el.type === "radio") {
      if (!focused) el.checked = el.value === val;
      const lab = el.closest("label");
      if (lab) { lab.classList.toggle("ok", !!r && val === el.value && r.ok); lab.classList.toggle("bad", !!r && val === el.value && !r.ok); }
      return;
    }
    if (!focused && el.value !== val) el.value = val;
    el.classList.toggle("ok", !!r && r.ok);
    el.classList.toggle("bad", !!r && !r.ok);
    const wc = document.querySelector(`#view [data-wc="${CSS.escape(el.dataset.ex + ":" + id)}"]`);
    if (wc) wc.textContent = countWords(el.value);
  });
}
function onPractice(e) {
  const el = e.target;
  if (!el.dataset?.item || !el.dataset.ex || el.matches(".g-score,.g-comment")) return;
  const r = route();
  if (!r.unit || !$("#view").contains(el)) return;
  const v = readInput(el);
  if (v === null) return;
  ((T.practice[practiceKey(r.unit)] ??= {})[el.dataset.ex] ??= {})[el.dataset.item] = v;
  patchUnit();
}
document.addEventListener("input", onPractice);
document.addEventListener("change", onPractice);

// ------------------------------------------------------------------ dates: done in class, set as homework
// groups/{gid}.dates[unitId][exId] = { done: "2026-12-23", set: "2026-12-23" }
const DATE_KINDS = { done: "Done in class", set: "Homework set" };
const todayISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const goodDate = (v) => /^20\d\d-\d\d-\d\d$/.test(v);
const fmtDay = (v) => new Date(v + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
function exDates(u, ex, g) {
  const d = g.dates?.[u.id]?.[ex.id] || {};
  return `<span class="ex-dates">${Object.entries(DATE_KINDS).map(([k, name]) => `<span class="row"><label>${name} <input type="date" data-date="${k}" data-unit="${esc(u.id)}" data-dex="${esc(ex.id)}" value="${esc(d[k] || "")}"></label>
    <button class="btn small" data-act="date-today" data-kind="${k}" data-unit="${esc(u.id)}" data-ex="${esc(ex.id)}">Today</button></span>`).join("")}</span>`;
}
function pageDates(u, sec) {
  return `<div class="ub page-dates"><span class="row"><b>Dates for this page</b><input type="date" id="page-date" value="${todayISO()}" aria-label="Date"></span>
    <span class="row">${Object.entries(DATE_KINDS).map(([k, name]) => `<button class="btn small" data-act="date-page" data-kind="${k}" data-unit="${esc(u.id)}" data-sec="${esc(sec.id)}">${name}: all exercises</button>`).join("")}</span></div>
    <p class="muted tip">These buttons fill in only the exercises that have no such date yet. You can change or clear any date above its exercise.</p>`;
}
const setDates = (upd) => guard(() => updateDoc(doc(db, "groups", T.gid), upd));
document.addEventListener("change", (e) => {
  const el = e.target;
  if (!el.matches?.("input[data-date]")) return;
  // an unfinished year (0002, 0020…) is not saved while the teacher is still typing
  if (el.value ? goodDate(el.value) : !el.validity.badInput) setDates({ [`dates.${el.dataset.unit}.${el.dataset.dex}.${el.dataset.date}`]: el.value });
});
async function datePage(unitId, secId, kind) {
  const day = $("#page-date").value;
  if (!goodDate(day)) { toast("Choose a date first."); return; }
  const g = group(), upd = {};
  const sec = T.unitData[unitId].content.sections.find((s) => s.id === secId);
  for (const b of sec.blocks) if (((b.type === "exercise" && !b.old) || (b.type === "discussion" && b.task)) && !g.dates?.[unitId]?.[b.id]?.[kind]) upd[`dates.${unitId}.${b.id}.${kind}`] = day;
  const n = Object.keys(upd).length;
  if (n) await setDates(upd);
  if (!T.lastError) toast(n ? `${DATE_KINDS[kind]}, ${fmtDay(day)}: ${n} ${n === 1 ? "exercise" : "exercises"}.` : "All the exercises on this page already have this date filled in.");
}
function viewDates() {
  const g = group();
  const head = pageHead("Teaching tools", "Lesson dates", g ? `Group ${esc(g.name)}: what you did in class and what you set as homework. The dates are entered above each exercise in the unit.` : "");
  if (!g) return head + `<div class="box">Create a group first.</div>`;
  const days = {};
  for (const u of T.units) {
    const dates = Object.entries(g.dates?.[u.id] || {}).filter(([, d]) => d.done || d.set);
    if (!dates.length) continue;
    const data = T.unitData[u.id];
    if (!data) { loadUnitData(u.id).then(() => render()); return head + `<p class="muted">Loading…</p>`; }
    const map = Object.fromEntries(dates);
    (data.content?.sections || []).forEach((sec, i) => {
      let n = 0;
      for (const b of sec.blocks) {
        const task = b.type === "discussion" && b.task;
        if (b.type !== "exercise" && !task && !(b.type === "flashcards" && b.numbered)) continue;
        if (!task && !b.old) n += 1;
        for (const k of Object.keys(DATE_KINDS)) {
          const day = map[b.id]?.[k];
          if ((b.type === "exercise" || task) && day) ((days[day] ??= {})[k] ??= []).push(`<li><a href="#${esc(u.id)}/${esc(sec.id)}">${secNo(u, i + 1)}${task || b.old ? "" : "." + n}</a> ${esc(b.title || "")}${task ? " (discussion)" : b.old ? " (earlier version)" : ""} <span class="muted">· ${esc(unitLbl(u))}, ${esc(sec.title)}</span></li>`);
        }
      }
    });
  }
  const list = Object.keys(days).sort().reverse();
  return head + (list.map((d) => `<div class="box day"><h3>${fmtDay(d)}</h3>${Object.entries(DATE_KINDS).map(([k, name]) => (days[d][k] ? `<p><b>${name}</b></p><ul>${days[d][k].join("")}</ul>` : "")).join("")}</div>`).join("")
    || `<div class="box">No dates yet. Open a unit and enter a date above an exercise, or use “Dates for this page”.</div>`);
}

// Exercises marked "check": "teacher" are checked one at a time, when the teacher decides
function exerciseBar(u, ex, g) {
  const done = (g.releasedEx?.[u.id] || []).includes(ex.id);
  return `<div class="ex-bar"><span>Group <b>${esc(g.name)}</b>: <span class="pill ${done ? "on" : "off"}">${done ? "checked · results shown" : "not checked yet"}</span></span>
    <span class="sp" style="flex:1"></span>
    ${done
      ? `<button class="btn small" data-act="check-ex" data-unit="${esc(u.id)}" data-ex="${esc(ex.id)}" title="Check again, e.g. for students who answered later">Re-check</button>
         <button class="btn small danger" data-act="uncheck-ex" data-unit="${esc(u.id)}" data-ex="${esc(ex.id)}">Hide results</button>`
      : `<button class="btn small good" data-act="check-ex" data-unit="${esc(u.id)}" data-ex="${esc(ex.id)}" ${g.openUnits.includes(u.id) ? "" : "disabled title=\"Open the unit for the group first\""}>Check this exercise now</button>`}
    ${exDates(u, ex, g)}</div>`;
}

async function checkExercise(gid, unitId, exId) {
  await guard(async () => {
    const { content, keys } = await loadUnitData(unitId, true);
    const ex = exercisesOf(content).find((e) => e.id === exId);
    if (!ex) throw new Error("Exercise not found.");
    const subs = (await getDocs(query(collection(db, "submissions"), where("groupId", "==", gid), where("unitId", "==", unitId)))).docs.map((d) => d.data());
    const answered = subs.filter((s) => Object.values(s.answers?.[exId] || {}).some((v) => String(v).trim()));
    if (!confirm(`Check “${ex.title}” for the group and show the students their results?\nStudents who have answered: ${answered.length} of ${T.students.length}.\nAfter this, students can no longer change their answers in this exercise.`)) return;
    let batch = writeBatch(db), n = 0;
    for (const s of subs) {
      const r = gradeExercise(ex, s.answers?.[exId], keys[exId]);
      if (!T.showCorrect) for (const it of Object.values(r.items)) delete it.correct;
      batch.set(doc(db, "exerciseResults", subId(unitId, s.uid)), {
        uid: s.uid, groupId: gid, unitId,
        items: { [exId]: r.items }, scores: { [exId]: { score: r.score, max: r.max } },
        updatedAt: serverTimestamp(),
      }, { merge: true });
      if (++n % 400 === 0) { await batch.commit(); batch = writeBatch(db); }
    }
    batch.update(doc(db, "groups", gid), { [`releasedEx.${unitId}`]: arrayUnion(exId) });
    await batch.commit();
    toast(`Exercise checked for ${subs.length} ${subs.length === 1 ? "student" : "students"}. They can see their results now.`);
  });
}

// Free writing ("kind": "open", "check": "teacher"): the check gives feedback, the text stays editable
function writingBar(u, ex, g) {
  const done = (g.feedbackEx?.[u.id] || []).includes(ex.id);
  return `<div class="ex-bar"><span>Group <b>${esc(g.name)}</b>: <span class="pill ${done ? "on" : "off"}">${done ? "feedback shown" : "not checked yet"}</span></span>
    <span class="sp" style="flex:1"></span>
    <span class="muted" data-wprog="${esc(ex.id)}"></span>
    <a class="pill ${aiReady() ? "on" : "off"}" href="#tools/checker" title="Change it in Teaching tools, Writing check">${aiReady() ? `AI · ${esc(endpoint().name)}` : "LanguageTool"}</a>
    <button class="btn small good" data-act="check-writing" data-unit="${esc(u.id)}" data-ex="${esc(ex.id)}" ${g.openUnits.includes(u.id) ? "" : "disabled"}>${done ? "Check again" : "Check the writing now"}</button>
    ${done ? `<button class="btn small danger" data-act="hide-writing" data-unit="${esc(u.id)}" data-ex="${esc(ex.id)}">Hide feedback</button>` : ""}
    ${exDates(u, ex, g)}</div>`;
}

async function checkWriting(gid, unitId, exId) {
  await guard(async () => {
    const { content } = await loadUnitData(unitId, true);
    const ex = exercisesOf(content).find((e) => e.id === exId);
    const subs = (await getDocs(query(collection(db, "submissions"), where("groupId", "==", gid), where("unitId", "==", unitId)))).docs.map((d) => d.data())
      .filter((s) => Object.values(s.answers?.[exId] || {}).some((v) => String(v).trim()));
    const eng = endpoint();
    if (!confirm(`Check the writing in “${ex.title}”?\nStudents with answers: ${subs.length}.\n`
      + (aiReady() ? `The texts (without names) are sent to ${eng.name}. If it does not answer, they are sent to LanguageTool.`
                   : "The texts (without names) are sent to LanguageTool for the grammar check (about 3 seconds per student).")
      + "\nStudents will see the feedback and can correct their texts.")) return;
    const V = await loadVocab();
    // a series or a film: count only the words of the episode with this exercise, not the whole module
    const watch = isWatch(T.units.find((x) => x.id === unitId));
    const scope = watch ? { sections: content.sections.filter((s) => (s.blocks || []).some((b) => b.id === exId)) } : content;
    const voc = taskVocabulary(scope, ex);
    if (watch) voc.scope = "episode";
    const gram = ex.grammar?.length ? ex.grammar.filter((id) => GRAMMAR[id]) : unitGrammar(scope);
    let n = 0, ltFailed = 0, aiFailed = 0, aiError = "";
    for (const s of subs) {
      n++;
      const prog = document.querySelector(`[data-wprog="${CSS.escape(exId)}"]`);
      if (prog) prog.textContent = `Checking ${n} of ${subs.length}…`;
      const known = new Set((ex.items || []).map((it) => it.id));
      const texts = Object.fromEntries(Object.entries(s.answers[exId] || {}).filter(([id]) => known.has(id)));
      const res = await checkTexts(texts, { ex, V, voc, gram });
      const fb = res.items;
      if (res.aiError) { aiFailed++; aiError = res.aiError; }
      if (res.ltFailed) ltFailed++;
      // a text changed after the previous check counts as an improved one (the game gives XP for it)
      const old = (await getDoc(doc(db, "exerciseResults", subId(unitId, s.uid)))).data() || {};
      const improved = Object.entries(old.feedback?.[exId] || {}).some(([id, f]) => fb[id] && norm(f.text) !== norm(fb[id].text));
      await setDoc(doc(db, "exerciseResults", subId(unitId, s.uid)), {
        uid: s.uid, groupId: gid, unitId,
        feedback: { [exId]: fb }, feedbackAt: { [exId]: serverTimestamp() },
        ...(improved ? { rev: { [exId]: (Number(old.rev?.[exId]) || 0) + 1 } } : {}),
      }, { merge: true });
      // the free services allow only a few requests a minute (LanguageTool: 20)
      if (n < subs.length && !res.ltFailed) await sleep(res.engine === "ai" ? eng.delay : 3200);
    }
    await updateDoc(doc(db, "groups", gid), { [`feedbackEx.${unitId}`]: arrayUnion(exId) });
    toast((ltFailed ? `Done. The grammar check was not available for ${ltFailed} of ${subs.length}; the vocabulary check worked.` : `Done: ${subs.length} texts checked. Students can see the feedback now.`)
      + (aiFailed ? ` AI did not answer for ${aiFailed} of ${subs.length} (${aiError}).` : ""), aiFailed ? 12000 : 7000);
  });
}

// One student's answers to one exercise. Grammar: AI if the teacher has switched it on (Writing check), otherwise, or if the
// AI does not answer, LanguageTool. The vocabulary level, phrases and unit grammar are always counted in this browser.
// Returns {items: {itemId: feedback}, engine, aiError, ltFailed}.
async function checkTexts(texts, { ex, V, voc, gram }) {
  const clean = Object.fromEntries(Object.entries(texts).map(([id, t]) => [id, String(t || "")]).filter(([, t]) => t.trim()));
  let ai = null, aiError = "", issues = {}, ltFailed = false;
  if (aiReady()) {
    const plain = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const prompts = Object.fromEntries((ex.items || []).filter((it) => clean[it.id] && plain(it.text)).map((it) => [it.id, plain(it.text)]));
    const task = `${ex.title || ""}. ${ex.rubric || ""}${ex.minWords ? ` At least ${ex.minWords} words.` : ""}`
      + (Object.keys(prompts).length ? ` ITEM PROMPTS (for a translation this is the sentence to translate: check that the meaning is kept): ${JSON.stringify(prompts)}` : "");
    try { ai = await aiCheck(clean, { task, grammar: gram.map((id) => ({ id, label: GRAMMAR[id].label })), speaking: !!ex.transcript }); }
    catch (e) { console.warn("AI check", e); aiError = e.message || "no answer"; }
  }
  if (!ai) {
    try { issues = await grammarCheck(clean); } catch (e) { console.warn(e); ltFailed = true; }
    // a transcript of a recording: the commas, capital letters and spelling are the computer's, not the student's
    if (ex.transcript) for (const id of Object.keys(issues)) issues[id] = issues[id].filter((x) => !["misspelling", "typographical", "whitespace"].includes(x.type) && !/punctuation|capitali[sz]ation|typography/i.test(x.category));
  }
  const items = {};
  for (const [id, text] of Object.entries(clean)) {
    const vocab = vocabProfile(text, V, voc.phrases);
    items[id] = { text, issues: (ai ? ai[id]?.issues : issues[id]) || [], grammarError: ltFailed, vocab, level: textLevel(vocab.counts),
      unitTotal: voc.phrases.length, scope: voc.scope,
      engine: ai ? "ai" : "languagetool", engineName: ai ? endpoint().name : "",
      comment: ai?.[id]?.comment || "", aiLevel: ai?.[id]?.level || "", target: ai?.[id]?.target || [] };
    const used = gram.length ? grammarUsed(text, gram) : [];
    items[id].grammar = used;
    items[id].grammarTotal = gram.length;
    items[id].grammarMissing = gram.filter((g) => !used.some((u) => u.id === g)).map((g) => GRAMMAR[g].label);
  }
  return { items, engine: ai ? "ai" : "languagetool", aiError, ltFailed };
}

// ================================================================== Writing check: which checker, the key, a place to try it
function viewChecker() {
  const s = aiSettings(), P = PROVIDERS[s.provider] || PROVIDERS.custom, ep = endpoint(s);
  const units = T.units.filter((u) => u.status !== "soon" && !isWatch(u));
  const tu = units.find((u) => u.id === T.tryUnit) || units.find((u) => u.id === T.unitId) || units[0];
  return pageHead("Teaching tools", "Writing check", "What happens when you click “Check the writing now” above a writing task.") + `
  <div class="box ai-box">
    <h3>Who looks for the mistakes</h3>
    <label class="ai-opt"><input type="radio" name="ai-on" value="0" ${s.on ? "" : "checked"}><span><b>LanguageTool.</b> Free, no key. Finds spelling and common grammar mistakes, but misses many mistakes in word use.</span></label>
    <label class="ai-opt"><input type="radio" name="ai-on" value="1" ${s.on ? "checked" : ""}><span><b>AI with your own key (Groq).</b> Finds more mistakes, explains them and writes a short comment for the student. If it does not answer, LanguageTool is used.</span></label>
    ${s.on ? `<div class="ai-fields">
        <label>Service <select id="ai-provider">${Object.entries(PROVIDERS).map(([k, p]) => `<option value="${k}" ${k === s.provider ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>
        <label class="grow">API key <input id="ai-key" type="password" autocomplete="off" value="${esc(s.key)}" placeholder="Paste your key"></label>
        <label>Model <input id="ai-model" list="ai-model-list" value="${esc(s.model || P.model)}"><datalist id="ai-model-list"></datalist></label>
        ${s.provider === "custom" ? `<label class="grow">Address <input id="ai-base" value="${esc(s.base)}" placeholder="https://…/v1"></label>` : ""}
      </div>
      <p class="muted">${esc(P.note)}${P.keys ? ` Get a key: <a href="${esc(P.keys)}" target="_blank" rel="noopener">${esc(P.keys.replace(/^https:\/\//, ""))}</a>.` : ""}</p>
      <div class="row"><button class="btn small primary" data-act="ai-test">Test the key</button><button class="btn small" data-act="ai-models">Show the models</button>${s.key ? `<button class="btn small danger" data-act="ai-forget">Delete the key</button>` : ""}
        <span id="ai-status" class="muted">${aiReady(s) ? `Switched on: ${esc(ep.name)}, ${esc(ep.model)}` : "There is no key yet, so LanguageTool is used."}</span></div>
      <p class="muted">The key is kept only in this browser: not in the course database and not on GitHub. Your other courses on the same site address use the same key and the same settings here.</p>` : ""}
    <p class="muted"><b>What is sent:</b> the student's text and, for AI, the task. Names and email addresses are not sent, unless a student writes them in the text. The vocabulary level (CEFR), the phrases and the unit grammar are counted in this browser.</p>
  </div>
  <div class="box ai-box">
    <h3>Try it</h3>
    ${units.length ? `<label>Phrases and grammar of <select id="try-unit">${units.map((u) => `<option value="${esc(u.id)}" ${u === tu ? "selected" : ""}>${esc(`${unitLbl(u)} · ${u.title}`)}</option>`).join("")}</select></label>` : ""}
    <textarea id="try-text" placeholder="Paste any text in English. Nothing is saved and students do not see it.">${esc(T.tryText || "")}</textarea>
    <div class="row"><button class="btn small primary" data-act="try-check">Check</button><span id="try-status" class="muted"></span></div>
    <div id="try-out">${T.tryOut || ""}</div>
  </div>`;
}
function readAiForm() {
  const s = aiSettings(), provider = $("#ai-provider")?.value || s.provider, changed = provider !== s.provider;
  return { ...s, provider, on: document.querySelector('input[name="ai-on"]:checked')?.value === "1",
    // each service has its own key and model: the key of one is never sent to another
    keys: { ...s.keys, [s.provider]: ($("#ai-key")?.value ?? s.key).trim() },
    key: changed ? s.keys?.[provider] || "" : ($("#ai-key")?.value ?? s.key).trim(),
    model: changed ? "" : ($("#ai-model")?.value ?? s.model).trim(), base: changed ? "" : ($("#ai-base")?.value ?? s.base).trim() };
}
document.addEventListener("change", (e) => {
  if (!e.target.closest?.(".ai-box")) return;
  T.tryText = $("#try-text")?.value ?? T.tryText;
  if (e.target.id === "try-unit") T.tryUnit = e.target.value;
  else if (/^ai-/.test(e.target.id || e.target.name)) {
    saveAiSettings(readAiForm());
    // typing a key or a model redraws nothing, so a click on "Test the key" right after it is not lost
    if (e.target.name === "ai-on" || e.target.id === "ai-provider") render(true);
  }
});
async function aiButton(act) {
  const s = readAiForm(), say = (h) => { const st = $("#ai-status"); if (st) st.innerHTML = h; };
  saveAiSettings(s);
  if (!s.key) return say("Paste the key first.");
  say("Asking…");
  try {
    if (act === "ai-test") {
      await testAi(s);
      say(`<b class="tg-ok">The key works.</b> ${esc(endpoint(s).name)}, ${esc(endpoint(s).model)}`);
    } else {
      const list = await listModels(s), dl = $("#ai-model-list");
      if (dl) dl.innerHTML = list.map((m) => `<option value="${esc(m)}">`).join("");
      say(`${list.length} models. Click the Model field to choose one.`);
    }
  } catch (e) { say(`<span class="tg-bad">${esc(e.message)}</span>`); }
}
async function tryCheck() {
  const say = (t) => { const st = $("#try-status"); if (st) st.textContent = t; };
  T.tryText = $("#try-text")?.value || "";
  if (!T.tryText.trim()) return say("Paste a text first.");
  say("Checking…");
  try {
    const V = await loadVocab(), id = $("#try-unit")?.value;
    const content = id ? (await loadUnitData(id)).content : null;
    const res = await checkTexts({ 1: T.tryText }, { ex: { title: "Free writing", items: [{ id: "1" }] }, V, voc: taskVocabulary(content, null), gram: unitGrammar(content) });
    T.tryOut = (res.aiError ? `<p class="tg-bad">AI did not answer (${esc(res.aiError)}), so LanguageTool was used.</p>` : "") + feedbackHTML(res.items[1], { teacher: true });
    const out = $("#try-out"); if (out) out.innerHTML = T.tryOut;
    say(res.ltFailed ? "" : `Checked by ${res.engine === "ai" ? endpoint().name : "LanguageTool"}`);
  } catch (e) { say("Error: " + (e.message || e)); }
}

function accessBar(u, g, secId) {
  if (isWatch(u)) {
    // series and films: each episode is opened for the group separately
    const sec = (u.sections || []).find((s) => s.id === secId);
    if (sec?.status === "soon") return "";
    const on = g.openUnits.includes(u.id) && secOpenFor(g, u, secId);
    return sec ? `<div class="ub"><span>Group <b>${esc(g.name)}</b>, this episode:
        <span class="pill ${on ? "on" : "off"}">${on ? "open" : "closed"}</span></span>
      <span class="row"><button class="btn small ${on ? "" : "good"}" data-act="toggle-sec" data-unit="${esc(u.id)}" data-sec="${esc(sec.id)}">${on ? "Close this episode" : "Open this episode for the group"}</button></span></div>` : "";
  }
  const open = g.openUnits.includes(u.id), rel = g.releasedUnits.includes(u.id), step = bySection(g, u);
  const sec = (u.sections || []).find((s) => s.id === secId), on = !!sec && open && secOpenFor(g, u, sec.id);
  const secBar = sec && sec.status !== "soon" ? `<div class="ub"><span>This section: <span class="pill ${on ? "on" : "off"}">${on ? "open" : "closed"}</span></span>
    <span class="row"><button class="btn small ${on ? "" : "good"}" data-act="toggle-sec" data-unit="${esc(u.id)}" data-sec="${esc(sec.id)}">${on ? "Close this section" : "Open this section for the group"}</button></span></div>` : "";
  return `<div class="ub"><span>Group <b>${esc(g.name)}</b>:
      <span class="pill ${open ? "on" : "off"}">${open ? (step ? secCount(g, u) : "open") : "closed"}</span>
      <span class="pill ${rel ? "on" : "off"}">${rel ? "results released" : "results hidden"}</span></span>
    <span class="row">
      <button class="btn small" data-act="toggle-open" data-unit="${esc(u.id)}">${open ? "Close for the group" : "Open for the group"}</button>
      ${stepButton(u, step)}
      ${rel ? `<button class="btn small danger" data-act="unrelease" data-unit="${esc(u.id)}">Hide results</button>`
            : `<button class="btn small good" data-act="release" data-unit="${esc(u.id)}" ${open ? "" : "disabled"}>Check &amp; release results</button>`}
    </span></div>${secBar}`;
}
// ordinary units: the whole unit at once or section by section
const secCount = (g, u) => `${nOpenSecs(g, u)} of ${(u.sections || []).length} sections open`;
const stepButton = (u, step) => ((u.sections || []).length < 2 ? "" : step
  ? `<button class="btn small" data-act="steps-off" data-unit="${esc(u.id)}">Open all sections</button>`
  : `<button class="btn small" data-act="steps-on" data-unit="${esc(u.id)}">Section by section</button>`);

// "Section by section": the sections where the group has already worked stay open (answers, checked tasks
// or dates); if there are none, the first section is open. The answers are never deleted.
async function startSteps(unitId) {
  await guard(async () => {
    const g = group(), u = T.units.find((x) => x.id === unitId);
    const { content } = await loadUnitData(unitId, true);
    const answers = (await getDocs(query(collection(db, "submissions"), where("groupId", "==", g.id), where("unitId", "==", unitId)))).docs.map((d) => d.data().answers);
    const seen = (id) => [g.releasedEx, g.feedbackEx].some((x) => x?.[unitId]?.includes(id)) || Object.values(g.dates?.[unitId]?.[id] || {}).some(Boolean)
      || answers.some((a) => hasAnswers(a, id) || String(a?._speech?.[id] ?? "").trim());
    const started = new Set((content?.sections || []).filter((s) => (s.blocks || []).some((b) => b.id && seen(b.id))).map((s) => s.id));
    const secs = (u.sections || []).filter((s) => !secSoon(u, s.id));
    const keep = secs.some((s) => started.has(s.id)) ? secs.filter((s) => started.has(s.id)) : secs.slice(0, 1);
    const shut = secs.filter((s) => !keep.includes(s));
    const names = (list) => list.map((s) => s.title).join(", ");
    if (!confirm(`Open “${u.title}” section by section for the group “${g.name}”?\nStudents in the group: ${T.students.length}.\n\nOpen: ${names(keep)}.${shut.length ? `\nClosed until you open them: ${names(shut)}.` : "\nThe group has already worked in every section, so nothing is closed now. Close the sections you want."}\n\nThe answers are kept in any case.`)) return;
    await updateDoc(doc(db, "groups", g.id), { stepUnits: arrayUnion(unitId), openUnits: arrayUnion(unitId), [`openSections.${unitId}`]: keep.map((s) => s.id) });
  });
}

// ================================================================== Access & results
// one row per section of a unit that is opened section by section
function secRows(u, g, open) {
  return (u.sections || []).map((s, k) => {
    const on = open && secOpenFor(g, u, s.id);
    return `<tr><td class="num">${esc(secNo(u, k + 1))}</td><td><a href="#${esc(u.id)}/${esc(s.id)}">${esc(s.title)}</a></td>
      <td>${s.status === "soon" ? `<span class="pill off">coming soon</span>` : `<span class="pill ${on ? "on" : "off"}">${on ? "open" : "closed"}</span>
        <button class="btn small" data-act="toggle-sec" data-unit="${esc(u.id)}" data-sec="${esc(s.id)}">${on ? "Close" : "Open"}</button>`}</td><td></td></tr>`;
  }).join("");
}
function viewAccess() {
  const g = group();
  const head = pageHead("Teaching tools", "Access &amp; results",
    "Students see changes immediately, without reloading the page.");
  if (!g) return head + `<div class="box">First create a group in <a href="#tools/groups">Groups &amp; students</a>.</div>`;
  const rows = T.units.map((u) => {
    const soon = u.status === "soon";
    const open = g.openUnits.includes(u.id), rel = g.releasedUnits.includes(u.id);
    if (isWatch(u)) {
      // a series or a film: one row per episode, each opened separately
      const eps = (u.sections || []).map((s, k) => {
        const on = open && secOpenFor(g, u, s.id);
        if (s.status === "soon") return `<tr><td class="num">${esc(secNo(u, k + 1))}</td><td>${esc(s.title)}</td>
          <td><span class="pill off">coming soon</span></td><td class="muted">being prepared</td></tr>`;
        return `<tr><td class="num">${esc(secNo(u, k + 1))}</td><td><a href="#${esc(u.id)}/${esc(s.id)}">${esc(s.title)}</a></td>
          <td><span class="pill ${on ? "on" : "off"}">${on ? "open" : "closed"}</span>
          <button class="btn small" data-act="toggle-sec" data-unit="${esc(u.id)}" data-sec="${esc(s.id)}">${on ? "Close" : "Open"}</button></td>
          <td class="muted">checked exercise by exercise</td></tr>`;
      }).join("");
      return `<tr class="sel"><td class="num">${esc(unitNum(u))}</td><td colspan="3"><b>${esc(u.title)}</b>${u.subtitle ? ` <span class="muted">· ${esc(u.subtitle)}</span>` : ""}${soon ? ` <span class="pill off">coming soon</span>` : ""}</td></tr>${eps}`;
    }
    const step = !soon && bySection(g, u);
    return `<tr class="${step ? "sel" : ""}">
      <td class="num">${unitNum(u)}</td>
      <td><a href="#${esc(u.id)}">${esc(u.title)}</a></td>
      <td>${soon ? `<span class="pill off">coming soon</span>` : `<span class="pill ${open ? "on" : "off"}">${open ? (step ? secCount(g, u) : "open") : "closed"}</span>
        <button class="btn small" data-act="toggle-open" data-unit="${esc(u.id)}">${open ? "Close" : "Open"}</button>
        ${stepButton(u, step)}`}</td>
      <td>${soon ? "" : `<span class="pill ${rel ? "on" : "off"}">${rel ? "released" : "hidden"}</span>
        ${rel
          ? `<button class="btn small" data-act="release" data-unit="${esc(u.id)}" title="Re-check, e.g. for work submitted late">Re-check</button>
             <button class="btn small danger" data-act="unrelease" data-unit="${esc(u.id)}">Hide</button>`
          : `<button class="btn small good" data-act="release" data-unit="${esc(u.id)}" ${open ? "" : "disabled"}>Check &amp; release</button>`}`}</td>
    </tr>${step ? secRows(u, g, open) : ""}`;
  }).join("");
  return head + `
  <div class="box"><b>Group: ${esc(g.name)}</b> <span class="muted">(code <code>${esc(g.id)}</code>)</span><br>
  <span class="muted">“Check &amp; release” marks all <b>submitted</b> work of the group against the keys, saves the results and shows them to the students. After that students can no longer change their answers.</span>
  <label class="row" style="margin-top:10px"><input type="checkbox" id="show-correct" ${T.showCorrect ? "checked" : ""}> Show students the correct answers to their mistakes</label></div>
  <table class="t"><tr><th>#</th><th>Unit</th><th>Access for the group</th><th>Results</th></tr>${rows}</table>`;
}

document.addEventListener("change", (e) => {
  if (e.target.id === "show-correct") { T.showCorrect = e.target.checked; ls.set("showCorrect", T.showCorrect ? "1" : "0"); }
  if (e.target.id === "view-who") { e.target.blur(); setStudent(e.target.value); return; }
  if (e.target.id === "inc-drafts") { T.includeDrafts = e.target.checked; render(true); }
  if (e.target.id === "g-filter") { T.groupFilter = e.target.value; render(true); }
  if (e.target.matches("select[data-move]")) guard(async () => {
    const uid = e.target.dataset.move, to = e.target.value;
    const st = T.users.find((x) => x.uid === uid);
    const from = st?.groupId;
    if (!to || to === from) return;
    const gTo = T.groups.find((g) => g.id === to);
    if (!confirm(`Move ${st?.name || "the student"} to the group “${gTo?.name || to}”?\nTheir answers, marks and test attempts move too, and the units and episodes open for them now stay open in the new group.`)) {
      e.target.value = from; return;
    }
    const n = await moveStudent(uid, from, to);
    toast(`The student has been moved to another group${n ? ` with ${n} ${n === 1 ? "piece" : "pieces"} of work` : ""}.`);
    await loadAllUsers();
  });
  if (e.target.id === "import-file") {
    const f = e.target.files[0];
    if (f) f.text().then((t) => { $("#import-text").value = t; });
  }
});

document.addEventListener("click", (e) => {
  heroTalentClick(e, render);
  const b = e.target.closest("[data-act]");
  if (!b) return;
  e.preventDefault();
  const act = b.dataset.act, u = b.dataset.unit;
  const handlers = {
    ...heroHandlers(b, { guard, toast, render, students: T.students, select: setStudent }),
    "toggle-sec": () => guard(async () => {
      const g = group(), s = b.dataset.sec, un = T.units.find((x) => x.id === u);
      const on = g.openUnits.includes(u) && secOpenFor(g, un, s);
      if (!bySection(g, un)) {
        // the first section opened or closed on its own: from now on this unit goes section by section
        const list = on ? (un.sections || []).map((x) => x.id).filter((x) => x !== s) : [s];
        await updateDoc(doc(db, "groups", T.gid), { stepUnits: arrayUnion(u), openUnits: arrayUnion(u), [`openSections.${u}`]: list });
        return;
      }
      await updateDoc(doc(db, "groups", T.gid), on
        ? { [`openSections.${u}`]: arrayRemove(s) }
        : { [`openSections.${u}`]: arrayUnion(s), openUnits: arrayUnion(u) });
    }),
    "toggle-open": () => guard(async () => {
      const open = group().openUnits.includes(u);
      await updateDoc(doc(db, "groups", T.gid), { openUnits: open ? arrayRemove(u) : arrayUnion(u) });
    }),
    "steps-on": () => startSteps(u),
    "steps-off": () => guard(async () => updateDoc(doc(db, "groups", T.gid), { stepUnits: arrayRemove(u), openUnits: arrayUnion(u), [`openSections.${u}`]: [] })),
    "release": () => releaseUnit(T.gid, u),
    "practice-clear": () => { delete T.practice[practiceKey(u)]; render(true); },
    "date-today": () => setDates({ [`dates.${u}.${b.dataset.ex}.${b.dataset.kind}`]: todayISO() }),
    "date-page": () => datePage(u, b.dataset.sec, b.dataset.kind),
    "check-ex": () => checkExercise(T.gid, u, b.dataset.ex),
    "check-writing": () => checkWriting(T.gid, u, b.dataset.ex),
    "ai-test": () => aiButton("ai-test"),
    "ai-models": () => aiButton("ai-models"),
    "ai-forget": () => { saveAiSettings({ ...aiSettings(), key: "", keys: {}, on: false }); T.tryOut = ""; render(true); },
    "try-check": () => tryCheck(),
    "hide-writing": () => guard(async () => updateDoc(doc(db, "groups", T.gid), { [`feedbackEx.${u}`]: arrayRemove(b.dataset.ex) })),
    "uncheck-ex": () => guard(async () => {
      if (!confirm("Hide the results of this exercise from the students? They will be able to change their answers again.")) return;
      await updateDoc(doc(db, "groups", T.gid), { [`releasedEx.${u}`]: arrayRemove(b.dataset.ex) });
    }),
    "unrelease": () => guard(async () => {
      if (!confirm("Hide the results from the students? Students will again be able to edit drafts they have not submitted.")) return;
      await updateDoc(doc(db, "groups", T.gid), { releasedUnits: arrayRemove(u) });
    }),
    "select-student": () => { T.selected = b.dataset.uid; if (route().tool !== "works") location.hash = "#tools/works"; else render(true); setTimeout(() => $("#detail")?.scrollIntoView({ behavior: "smooth" }), 50); },
    "save-grades": () => saveGrades(b.dataset.uid),
    "return": () => guard(async () => {
      const note = prompt("Return this work to the student for revision.\nComment for the student (optional): what should be improved?", "");
      if (note === null) return;
      await updateDoc(doc(db, "submissions", subId(T.unitId, b.dataset.uid)), { status: "draft", returnNote: note.trim().slice(0, 1000), returnedAt: serverTimestamp() });
      toast("The work has been returned to the student.");
    }),
    "import": () => importCourse(),
    "delete-unit": () => deleteUnit(u),
    "create-group": () => createGroup(),
    "load-users": () => loadAllUsers(),
    "remove-student": () => removeStudent(b.dataset.uid),
    "test-open": () => openTest(b.dataset.key),
    "test-close": () => guard(async () => {
      if (!confirm("Close the test? Students who have not finished will not be able to continue.")) return;
      await updateDoc(doc(db, "groups", T.gid), { [`tests.${b.dataset.key}.open`]: false });
    }),
    "test-release": () => releaseTest(b.dataset.key),
    "test-unrelease": () => guard(async () => updateDoc(doc(db, "groups", T.gid), { [`tests.${b.dataset.key}.released`]: false })),
    "test-select": () => { T.testSel = b.dataset.key; subscribeAttempts(); render(true); },
    "test-reset": () => guard(async () => {
      if (!confirm("Delete this student's attempt so that they can take the test again?")) return;
      const id = `${T.testSel}__${b.dataset.uid}`;
      await Promise.all([deleteDoc(doc(db, "testAttempts", id)), deleteDoc(doc(db, "testResults", id))]);
      toast("The student can start the test again.");
    }),
  };
  handlers[act]?.();
});

// Marking runs in the teacher's browser: only teachers are allowed to read the keys.
async function releaseUnit(gid, unitId) {
  await guard(async () => {
    const { content, keys } = await loadUnitData(unitId, true);
    if (!content) throw new Error("This unit has no content.");
    const subs = (await getDocs(query(collection(db, "submissions"), where("groupId", "==", gid), where("unitId", "==", unitId))))
      .docs.map((d) => d.data()).filter((s) => s.status === "submitted");
    const drafts = T.unitId === unitId ? T.subs.filter((s) => s.status === "draft").length : 0;
    if (!confirm(`Check the work and show the results to the students?\nSubmitted: ${subs.length}${drafts ? `\nNot submitted (drafts): ${drafts}. These will not be checked and can no longer be edited.` : ""}`)) return;
    const prev = Object.fromEntries((await getDocs(query(collection(db, "results"), where("groupId", "==", gid), where("unitId", "==", unitId))))
      .docs.map((d) => [d.data().uid, d.data()]));
    let batch = writeBatch(db), n = 0;
    for (const sub of subs) {
      const r = buildResult({ sub, content, keys, manual: prev[sub.uid]?.manual || {}, showCorrect: T.showCorrect });
      batch.set(doc(db, "results", subId(unitId, sub.uid)), { ...r, gradedAt: serverTimestamp() });
      if (++n % 400 === 0) { await batch.commit(); batch = writeBatch(db); }
    }
    batch.update(doc(db, "groups", gid), { releasedUnits: arrayUnion(unitId) });
    await batch.commit();
    toast(`Done: ${subs.length} ${subs.length === 1 ? "piece of work" : "pieces of work"} checked. Students can see their results now.`);
  });
}

// ================================================================== Student work
function viewWorks() {
  const g = group(), u = unit();
  const head = pageHead("Teaching tools", "Student work",
    g && u ? `${esc(unitLbl(u))} · ${esc(u.title)} — group ${esc(g.name)}` : "");
  if (!g || !u) return head + `<div class="box">Choose a group and a unit at the top of the page.</div>`;
  const data = T.unitData[u.id];
  if (!data) return head + `<p class="muted">Loading…</p>`;
  if (!data.content) return head + `<div class="box">This unit has no content yet.</div>`;
  const subBy = Object.fromEntries(T.subs.map((s) => [s.uid, s]));
  const exs = currentExercises(data.content), talks = talksOf(data.content);
  const totalItems = exs.reduce((n, ex) => n + (ex.items || []).length, 0);
  const openTotal = exs.filter((ex) => !isAuto(ex)).reduce((n, ex) => n + ex.items.length, 0);
  const rows = T.students.map((st) => {
    const s = subBy[st.uid], r = T.results[st.uid];
    const filled = s ? exs.reduce((n, ex) => n + (ex.items || []).filter((it) => String(s.answers?.[ex.id]?.[it.id] ?? "").trim()).length, 0) : 0;
    const auto = s ? gradeAuto(data.content, s.answers, data.keys) : null;
    const status = !s ? `<span class="pill off">not started</span>` : s.status === "submitted" ? `<span class="pill on">submitted</span>` : s.returnedAt ? `<span class="pill warn">returned</span>` : `<span class="pill warn">draft</span>`;
    const openDone = r ? openTotal - (r.manualPending ?? openTotal) : 0;
    return `<tr class="${T.selected === st.uid ? "sel" : ""}">
      <td><b>${esc(st.name)}</b><br><small class="muted">${esc(st.email)}</small></td>
      <td>${status}</td>
      <td>${s ? fmtTime(s.status === "submitted" ? s.submittedAt : s.updatedAt) : ""}</td>
      <td class="num">${filled} / ${totalItems}</td>
      <td class="num">${talks.length ? `${talks.filter((b) => talkDone(s?.answers, b.id)).length} / ${talks.length}` : "—"}</td>
      <td class="num">${auto ? `${auto.score} / ${auto.max}` : ""}</td>
      <td class="num">${openTotal ? `${openDone} / ${openTotal}` : "—"}</td>
      <td class="num">${r ? `<b>${r.score} / ${r.max}</b>` : ""}</td>
      <td>${s ? `<button class="btn small" data-act="select-student" data-uid="${esc(st.uid)}">Open</button>` : ""}</td>
    </tr>`;
  }).join("");
  return head + `
    <p class="muted">The table updates live while students work. “Auto” is a preliminary score against the keys (students do not see it until you release the results). “Open” shows how many open answers you have already marked.</p>
    <table class="t"><tr><th>Student</th><th>Status</th><th>Last change</th><th>Answered</th><th>Discussions</th><th>Auto</th><th>Open</th><th>Total</th><th></th></tr>
    ${rows || `<tr><td colspan="9" class="muted">There are no students in this group yet.</td></tr>`}</table>
    <div id="detail">${T.selected ? studentDetail(T.selected, data) : ""}</div>`;
}

function studentDetail(uid, data) {
  const st = T.students.find((s) => s.uid === uid);
  const sub = T.subs.find((s) => s.uid === uid);
  if (!st || !sub) return "";
  const r = T.results[uid];
  const auto = gradeAuto(data.content, sub.answers, data.keys);
  const u = unit(), n = unitNum(u);
  const body = data.content.sections.map((sec, i) => {
    const exs = (sec.blocks || []).filter((b) => b.type === "exercise" && (!b.old || hasAnswers(sub.answers, b.id)));
    if (!exs.length) return "";
    return `<h3>${secNo(u, i + 1)} ${esc(sec.title)}</h3>` + exs.map((ex, j) => renderExercise(ex, {
      num: ex.old ? "old" : `${secNo(u, i + 1)}.${j + 1}`,
      answers: sub.answers?.[ex.id] || {}, speech: sub.answers?._speech?.[ex.id],
      readOnly: true,
      auto: isAuto(ex) ? auto.items[ex.id] : undefined,
      manual: r?.manual?.[ex.id],
      grading: isManual(ex) && !ex.old,
      itemExtra: T.exr?.[uid]?.feedback?.[ex.id] ? (itemId) => feedbackHTML(T.exr[uid].feedback[ex.id][itemId], { checkedAt: fmtTime(T.exr[uid].feedbackAt?.[ex.id]), teacher: true }) : null,
    })).join("");
  }).join("");
  return `<div class="box">
    <div class="row" style="justify-content:space-between">
      <h2 style="margin:0">${esc(st.name)} <span class="muted" style="font-size:16px">· auto-checked ${auto.score}/${auto.max}</span></h2>
      <div class="row">
        ${sub.status === "submitted" && !group()?.releasedUnits.includes(T.unitId) ? `<button class="btn small" data-act="return" data-uid="${esc(uid)}">Return for revision</button>` : ""}
        <button class="btn small primary" data-act="save-grades" data-uid="${esc(uid)}">Save marks</button>
      </div>
    </div>
    <p class="muted">Green — correct; red — mistake, with the correct answer next to it. For open answers, enter a score and a comment, then click “Save marks”. If the results are already released, the student sees the mark immediately.</p>
    ${body}
    <div class="row"><button class="btn primary" data-act="save-grades" data-uid="${esc(uid)}">Save marks</button></div>
  </div>`;
}

async function saveGrades(uid) {
  await guard(async () => {
    const data = await loadUnitData(T.unitId);
    const sub = T.subs.find((s) => s.uid === uid);
    const manual = structuredClone(T.results[uid]?.manual || {});
    document.querySelectorAll("#detail .g-score").forEach((inp) => {
      const ex = inp.dataset.ex, it = inp.dataset.item;
      const com = document.querySelector(`#detail .g-comment[data-ex="${CSS.escape(ex)}"][data-item="${CSS.escape(it)}"]`);
      manual[ex] ??= {};
      manual[ex][it] = { score: inp.value === "" ? null : Number(inp.value), comment: com?.value || "" };
    });
    const showCorrect = T.results[uid]?.showCorrect ?? T.showCorrect;
    const r = buildResult({ sub, content: data.content, keys: data.keys, manual, showCorrect });
    await setDoc(doc(db, "results", subId(T.unitId, uid)), { ...r, gradedAt: serverTimestamp() });
    document.activeElement?.blur();
    toast("Marks saved.");
    render(true);
  });
}

// ================================================================== Analytics
function viewStats() {
  const g = group(), u = unit();
  const head = pageHead("Teaching tools", "Analytics",
    g && u ? `${esc(unitLbl(u))} · ${esc(u.title)} — group ${esc(g.name)}` : "")
    + `<label class="row"><input type="checkbox" id="inc-drafts" ${T.includeDrafts ? "checked" : ""}> include drafts that have not been submitted</label>`;
  if (!g || !u) return head + `<div class="box">Choose a group and a unit at the top of the page.</div>`;
  const data = T.unitData[u.id];
  if (!data?.content) return head + `<p class="muted">No data.</p>`;
  const talkTable = talkStats(data.content);
  const subs = T.subs.filter((s) => s.status === "submitted" || T.includeDrafts);
  const exs = currentExercises(data.content);
  const nameOf = Object.fromEntries(T.students.map((s) => [s.uid, s.name]));
  if (!subs.length) return head + `<div class="box">No ${T.includeDrafts ? "work" : "submitted work"} yet.</div>` + talkTable;

  // per question
  const items = [];
  for (const ex of exs) {
    if (!isAuto(ex)) continue;
    for (const it of ex.items) {
      const key = data.keys?.[ex.id]?.[it.id];
      let ok = 0; const wrong = {};
      for (const s of subs) {
        const given = s.answers?.[ex.id]?.[it.id] ?? "";
        if (norm(given) && (Array.isArray(key) ? key : [key]).some((k) => norm(k) === norm(given))) ok++;
        else { const w = norm(given) || "(blank)"; wrong[w] = (wrong[w] || 0) + 1; }
      }
      items.push({ ex, it, key, ok, n: subs.length, pct: Math.round((100 * ok) / subs.length), wrong: Object.entries(wrong).sort((a, b) => b[1] - a[1]) });
    }
  }
  // per student and exercise
  const perStudent = subs.map((s) => {
    const a = gradeAuto(data.content, s.answers, data.keys);
    const byEx = {};
    for (const ex of exs) if (isAuto(ex)) {
      const v = Object.values(a.items[ex.id] || {});
      byEx[ex.id] = v.length ? Math.round((100 * v.filter((x) => x.ok).length) / v.length) : null;
    }
    return { s, a, byEx, pct: a.max ? Math.round((100 * a.score) / a.max) : 0 };
  }).sort((x, y) => x.pct - y.pct);
  const avg = Math.round(perStudent.reduce((n, p) => n + p.pct, 0) / perStudent.length);
  const autoEx = exs.filter(isAuto);
  const openItems = exs.filter((ex) => !isAuto(ex)).reduce((n, ex) => n + ex.items.length, 0);
  const graded = Object.values(T.results).reduce((n, r) => n + (openItems - (r.manualPending ?? openItems)), 0);

  const wrongHTML = (w) => w.slice(0, 3).map(([ans, c]) => `“${esc(ans)}” ×${c}`).join(", ");
  const itemRow = (x) => `<tr>
      <td>${esc(x.ex.title)}<br><small class="muted">${esc(KIND_LABEL[x.ex.kind])}</small></td>
      <td>${esc(x.it.id)}. ${(x.it.text || "").replace("___", "_____").replace(/<[^>]*>/g, "").slice(0, 90)}</td>
      <td><span class="keyhint" style="margin:0">${esc(keyText(x.key))}</span></td>
      <td class="num">${x.pct}%<div class="bar"><i style="width:${x.pct}%;background:${heat(x.pct)}"></i></div></td>
      <td class="wrong-list">${wrongHTML(x.wrong)}</td></tr>`;
  const hardest = [...items].sort((a, b) => a.pct - b.pct).slice(0, 10);

  return head + `
    <div class="cards">
      <div class="card"><b>${subs.length} / ${T.students.length}</b><span>pieces of work / students</span></div>
      <div class="card"><b>${avg}%</b><span>average auto-checked score</span></div>
      <div class="card"><b>${hardest[0] ? hardest[0].pct + "%" : "—"}</b><span>most difficult question</span></div>
      ${openItems ? `<div class="card"><b>${graded} / ${openItems * subs.length}</b><span>open answers marked</span></div>` : ""}
    </div>
    <h3>Questions students found most difficult</h3>
    <table class="t"><tr><th>Exercise</th><th>Question</th><th>Key</th><th>Correct</th><th>Most common mistakes</th></tr>${hardest.map(itemRow).join("")}</table>

    <h3>Results by student and exercise</h3>
    <div style="overflow-x:auto"><table class="t"><tr><th>Student</th><th>Total</th>${autoEx.map((ex) => `<th title="${esc(ex.title)}">${esc(ex.title.slice(0, 22))}</th>`).join("")}<th></th></tr>
    ${perStudent.map((p) => `<tr><td>${esc(nameOf[p.s.uid] || p.s.uid)}${p.s.status !== "submitted" ? ` <span class="pill warn">draft</span>` : ""}</td>
      <td class="num"><b>${p.a.score}/${p.a.max}</b> (${p.pct}%)</td>
      ${autoEx.map((ex) => `<td class="heat" style="background:${heat(p.byEx[ex.id], true)}">${p.byEx[ex.id] ?? "—"}%</td>`).join("")}
      <td><button class="btn small" data-act="select-student" data-uid="${esc(p.s.uid)}">Answers</button></td></tr>`).join("")}
    </table></div>

    ${talkTable}

    <details><summary>All questions in order (${items.length})</summary>
    <table class="t"><tr><th>Exercise</th><th>Question</th><th>Key</th><th>Correct</th><th>Wrong answers</th></tr>${items.map(itemRow).join("")}</table></details>`;
}
// Questions for discussion: how many each student has marked as done, section by section.
// Drafts count here too: the Done buttons are clicked during the course, not when the unit is submitted.
function talkStats(content) {
  const talks = talksOf(content);
  if (!talks.length || !T.students.length) return "";
  const secs = content.sections.map((s) => ({ s, list: talks.filter((b) => b.sectionId === s.id) })).filter((x) => x.list.length);
  const rows = T.students.map((st) => {
    const a = T.subs.find((x) => x.uid === st.uid)?.answers;
    const days = talks.map((b) => talkDone(a, b.id)).filter(Boolean).sort();
    const cell = (list) => { const n = list.filter((b) => talkDone(a, b.id)).length; return { n, of: list.length, p: Math.round((100 * n) / list.length) }; };
    const all = cell(talks);
    return `<tr><td>${esc(st.name)}</td><td class="num"><b>${all.n} / ${all.of}</b> (${all.p}%)</td>
      ${secs.map((x) => { const c = cell(x.list); return `<td class="heat" style="background:${c.n ? heat(c.p, true) : "transparent"}">${c.n} / ${c.of}</td>`; }).join("")}
      <td>${days.length ? shortDay(days[days.length - 1]) : "—"}</td></tr>`;
  }).join("");
  return `<h3>Questions for discussion: marked as done</h3>
    <div style="overflow-x:auto"><table class="t" id="talk-stats"><tr><th>Student</th><th>Total</th>${secs.map((x) => `<th title="${esc(x.s.subtitle || "")}">${secNo(unit(), content.sections.indexOf(x.s) + 1)} ${esc(x.s.title)}</th>`).join("")}<th>Last one</th></tr>${rows}</table></div>`;
}
function heat(p, light) {
  if (p === null || p === undefined) return "transparent";
  const c = p >= 80 ? [29, 107, 69] : p >= 50 ? [192, 138, 46] : [162, 58, 42];
  return light ? `rgba(${c.join(",")},.15)` : `rgb(${c.join(",")})`;
}

// ================================================================== Course content
function viewContent() {
  const rows = T.units.map((u) => `<tr>
    <td class="num">${esc(u.order)}</td><td><code>${esc(u.id)}</code></td><td>${u.status === "soon" ? esc(u.title) : `<a href="#${esc(u.id)}">${esc(u.title)}</a>`}</td>
    <td>${u.status === "soon" ? `<span class="pill off">coming soon</span>` : `<span class="pill on">${(u.sections || []).length} ${isWatch(u) ? "episodes" : "sections"}</span>`}</td>
    <td><button class="btn small danger" data-act="delete-unit" data-unit="${esc(u.id)}">Delete</button></td></tr>`).join("");
  return pageHead("Teaching tools", "Course content", "Units are imported from a JSON file that you keep on your computer.") + `
  <div class="box">
    <h3 style="margin-top:0">Import units from JSON</h3>
    <p class="muted">Keep the course file on your computer, not in the public repository. On import, the <code>answer</code> fields are removed from the exercises and stored separately as keys, and <code>teacher-note</code> blocks become teaching notes. Students receive neither.
    Importing a unit with an existing <code>id</code> replaces it; students' answers are kept.</p>
    <div class="row"><input type="file" id="import-file" accept=".json,application/json"></div>
    <textarea class="json" id="import-text" placeholder='{"units":[{"id":"u1","order":1,"title":"…","sections":[…]}]}'></textarea>
    <div class="row"><button class="btn primary" data-act="import" id="import-btn">Import</button><span id="import-status" class="muted">${T.importStatus || ""}</span></div>
  </div>
  <table class="t"><tr><th>#</th><th>id</th><th>Unit</th><th>Status</th><th></th></tr>${rows || `<tr><td colspan="5" class="muted">The course is empty. Import a JSON file.</td></tr>`}</table>`;
}

// Strip the answers out of one exercise: returns the exercise for students and its keys
function stripExercise(b, seen, where) {
  if (!b.id || seen.has(b.id)) throw new Error(`Missing or repeated exercise id “${b.id}” (${where})`);
  seen.add(b.id);
  if (!KIND_LABEL[b.kind]) throw new Error(`Exercise ${b.id}: unknown kind “${b.kind}” (gap | match | mcq | open)`);
  const keys = {};
  const items = (b.items || []).map((it) => {
    const { answer, ...rest } = it;
    if (it.id === undefined) throw new Error(`Exercise ${b.id}: an item has no id`);
    rest.id = String(it.id);
    if (b.kind !== "open" && b.graded !== false) {
      if (answer === undefined || answer === "") throw new Error(`Exercise ${b.id}, item ${it.id}: no answer`);
      keys[rest.id] = answer;
    }
    return rest;
  });
  return { ex: { ...b, type: "exercise", items }, keys };
}

function splitUnit(u) {
  if (!u.id || !/^[A-Za-z0-9_-]+$/.test(u.id)) throw new Error(`Invalid unit id “${u.id}” (use Latin letters, digits, - and _)`);
  if (!u.title) throw new Error(`Unit ${u.id} has no title`);
  const hasContent = Array.isArray(u.sections) && u.sections.some((s) => (s.blocks || []).length);
  const meta = {
    title: u.title, order: Number(u.order ?? 0),
    ...(u.track === "watch" ? { track: "watch" } : {}), ...(u.subtitle ? { subtitle: String(u.subtitle) } : {}),
    ...(u.code ? { code: String(u.code) } : {}),
    status: u.status || (hasContent ? "ready" : "soon"),
    sections: (u.sections || []).map((s) => ({ id: s.id, title: s.title, ...(s.subtitle ? { subtitle: s.subtitle } : {}), ...(s.status === "soon" ? { status: "soon" } : {}) })),
  };
  // timed tests: hidden from students until the teacher opens them
  const tests = {}, testKeys = {};
  for (const t of u.tests || []) {
    if (!t.id || !/^[A-Za-z0-9_-]+$/.test(t.id) || tests[t.id]) throw new Error(`Unit ${u.id}: test with a missing or repeated id “${t.id}”`);
    if (!(Number(t.minutes) > 0)) throw new Error(`Test ${t.id}: set "minutes" (the time limit)`);
    const seenT = new Set(), keysT = {}, notesT = [], exercises = [];
    // besides exercises, a test may have texts, pictures and recordings; teaching notes (the script) stay with the keys
    for (const b of t.exercises || []) {
      if (b.type === "teacher-note") { notesT.push({ at: exercises.length, html: b.html }); continue; }
      if (b.type && b.type !== "exercise") { exercises.push(b); continue; }
      const r = stripExercise(b, seenT, `${u.id}, test ${t.id}`);
      keysT[b.id] = r.keys;
      exercises.push(r.ex);
    }
    tests[t.id] = { unitId: u.id, testId: t.id, title: t.title || "Test", minutes: Number(t.minutes), rubric: t.rubric || "", exercises };
    testKeys[t.id] = { title: t.title || "Test", minutes: Number(t.minutes), keys: keysT, notes: notesT };
  }
  if (!hasContent) return { meta, tests, keys: Object.keys(tests).length ? { exercises: {}, notes: {}, tests: testKeys } : null };
  const keys = {}, notes = {}, seen = new Set();
  const sections = u.sections.map((s) => {
    if (!s.id || !s.title) throw new Error(`A section in unit ${u.id} has no id or title`);
    const blocks = [];
    for (const b of s.blocks || []) {
      if (b.type === "teacher-note") { (notes[s.id] ??= []).push({ at: blocks.length, html: b.html }); continue; }
      if (b.type !== "exercise") { blocks.push(b); continue; }
      const r = stripExercise(b, seen, u.id);
      keys[b.id] = r.keys;
      blocks.push(r.ex);
    }
    return { id: s.id, title: s.title, ...(s.subtitle ? { subtitle: s.subtitle } : {}), blocks };
  });
  meta.game = gameIndex({ id: u.id, track: u.track }, { sections });
  return { meta, content: { sections }, tests, keys: { exercises: keys, notes, tests: testKeys } };
}

function setImportStatus(html) {
  T.importStatus = html;
  const el = $("#import-status");
  if (el) el.innerHTML = html;
}
async function importCourse() {
  const btn = $("#import-btn");
  if (btn) btn.disabled = true;
  setImportStatus("Importing…");
  // if the database does not confirm the import, say so instead of waiting silently
  const slow = setTimeout(() => setImportStatus("<b>Still waiting for the database…</b> Check the internet connection. If this message stays, reload the page and import again."), 20000);
  await guard(async () => {
    const raw = $("#import-text").value.trim();
    if (!raw) throw new Error("Paste JSON or choose a file.");
    let json;
    try { json = JSON.parse(raw); } catch (e) { throw new Error("The JSON has an error: " + e.message); }
    const list = json.units || [json];
    const parts = list.map(splitUnit);          // validate everything first
    const batch = writeBatch(db);
    parts.forEach((p, i) => {
      const id = list[i].id;
      batch.set(doc(db, "units", id), p.meta);
      if (p.content) batch.set(doc(db, "unitContent", id), p.content);
      if (p.keys) batch.set(doc(db, "answerKeys", id), p.keys);
      for (const [tid, t] of Object.entries(p.tests || {})) batch.set(doc(db, "testContent", `${id}--${tid}`), t);
    });
    await batch.commit();
    for (const l of list) delete T.unitData[l.id];
    T.testsLoaded = false;
    $("#import-text").value = "";
    const summary = parts.filter((p) => p.content).map((p, i) => {
      const u = list[parts.indexOf(p)];
      const nEx = p.content.sections.reduce((n, sec) => n + sec.blocks.filter((b) => b.type === "exercise" || b.numbered).length, 0);
      return `${u.title}: ${p.content.sections.length} ${p.content.sections.length === 1 ? "section" : "sections"}, ${nEx} exercises`;
    }).join("; ");
    setImportStatus(`<b style="color:var(--ok)">✓ Imported ${parts.length} units at ${fmtTime(new Date())}.</b> ${esc(summary)}`);
    toast(`Units imported: ${parts.length}`);
    ctxKey = ""; subscribeCtx(); render(true);
  });
  clearTimeout(slow);
  if (btn) btn.disabled = false;
  if (T.importStatus === "Importing…") setImportStatus(`<b style="color:var(--bad)">The import did not work:</b> ${esc(T.lastError || "unknown error")}`);
}

async function deleteUnit(u) {
  if (!confirm(`Delete unit “${u}” together with its keys? Students' answers stay in the database.`)) return;
  await guard(async () => {
    await Promise.all(["units", "unitContent", "answerKeys"].map((c) => deleteDoc(doc(db, c, u))));
    toast("Unit deleted.");
  });
}

// ================================================================== Groups & students
function viewGroups() {
  // the list is refreshed every time the page is opened (new students may have registered meanwhile)
  if (!T.usersLoaded || Date.now() - (T.usersAt || 0) > 10000) setTimeout(loadAllUsers, 0);
  const counts = {};
  T.users.forEach((u) => (counts[u.groupId] = (counts[u.groupId] || 0) + 1));
  const filter = T.groupFilter ?? T.gid;
  const list = T.users.filter((u) => !filter || u.groupId === filter).sort((a, b) => a.name.localeCompare(b.name));
  return pageHead("Teaching tools", "Groups &amp; students", "Students enter the group code when they create an account.") + `
  <div class="box"><div class="row">
    <input id="g-name" placeholder="Group name, e.g. PA-21">
    <input id="g-code" placeholder="Code (optional)" style="width:12em">
    <button class="btn primary" data-act="create-group">Create group</button>
  </div><p class="muted" style="margin:8px 0 0">If you leave the code empty, one will be generated.</p></div>
  <table class="t"><tr><th>Code</th><th>Group</th><th>Students</th><th>Open units</th></tr>
  ${T.groups.map((g) => `<tr><td><code>${esc(g.id)}</code></td><td>${esc(g.name)}</td><td class="num">${T.usersLoaded ? counts[g.id] || 0 : "…"}</td><td>${g.openUnits.map((id) => { const u = T.units.find((x) => x.id === id); return u ? unitNum(u) : esc(id); }).join(", ") || "—"}</td></tr>`).join("")
    || `<tr><td colspan="4" class="muted">No groups yet.</td></tr>`}</table>

  <h3>Students</h3>
  <div class="row">Show: <select id="g-filter"><option value="">all groups</option>${T.groups.map((g) => `<option value="${esc(g.id)}" ${filter === g.id ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select>
  <button class="btn small" data-act="load-users">Refresh</button></div>
  <table class="t"><tr><th>Name</th><th>Email</th><th>Group</th><th></th></tr>
  ${list.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td>
    <td><select data-move="${esc(u.uid)}">${T.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === u.groupId ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></td>
    <td><button class="btn small danger" data-act="remove-student" data-uid="${esc(u.uid)}">Remove from course</button></td></tr>`).join("")
    || `<tr><td colspan="4" class="muted">${T.usersLoaded ? "No students" : "Loading…"}</td></tr>`}</table>
  <p class="muted">Removing a student deletes their profile and all their answers, marks and test attempts. The student can no longer open the course with this account.</p>`;
}

// Moving a student to another group: their answers, results and test attempts are stored with the
// group id, so they move too; what was open (or already checked) for them in the old group is added
// to the new group, so the student keeps seeing the same units and episodes.
async function moveStudent(uid, from, to) {
  const COLLS = ["submissions", "exerciseResults", "results", "testAttempts", "testResults"];
  const snaps = await Promise.all(COLLS.map((c) => getDocs(query(collection(db, c), where("uid", "==", uid)))));
  const gFrom = T.groups.find((g) => g.id === from), gTo = T.groups.find((g) => g.id === to);
  const units = new Set(), tests = new Set(), stepped = [];
  const batch = writeBatch(db);
  let moved = 0;
  snaps.forEach((s, i) => s.docs.forEach((d) => {
    const x = d.data();
    if (x.unitId) units.add(x.unitId);
    if (x.testKey) tests.add(x.testKey);
    if (x.groupId === to) return;
    batch.update(doc(db, COLLS[i], d.id), { groupId: to });
    if (COLLS[i] === "submissions") moved++;
  }));
  if (gFrom && gTo) {
    // what the student could open before stays open; checked exercises and released results only for their work
    const upd = {};
    if (gFrom.openUnits.length) upd.openUnits = arrayUnion(...gFrom.openUnits);
    for (const [u, sec] of Object.entries(gFrom.openSections || {})) if (sec?.length) upd[`openSections.${u}`] = arrayUnion(...sec);
    for (const u of T.units.filter((x) => !isWatch(x) && gFrom.openUnits.includes(x.id))) {
      const key = `openSections.${u.id}`, here = gTo.openUnits.includes(u.id), ids = (u.sections || []).map((s) => s.id);
      if (bySection(gFrom, u)) {
        // the new group has the whole unit open: it stays so; closed there: the unit opens with the same sections
        if (here && !bySection(gTo, u)) delete upd[key];
        else if (!here) { stepped.push(u.id); upd[key] = gFrom.openSections?.[u.id] || []; }
      } else if (bySection(gTo, u) && ids.length) upd[key] = arrayUnion(...ids);
    }
    if (stepped.length) upd.stepUnits = arrayUnion(...stepped);
    for (const u of units) {
      const ex = gFrom.releasedEx?.[u] || [], fb = gFrom.feedbackEx?.[u] || [];
      if (ex.length) upd[`releasedEx.${u}`] = arrayUnion(...ex);
      if (fb.length) upd[`feedbackEx.${u}`] = arrayUnion(...fb);
    }
    for (const [u, exs] of Object.entries(gFrom.dates || {}))
      for (const [ex, d] of Object.entries(exs)) if (!gTo.dates?.[u]?.[ex]) upd[`dates.${u}.${ex}`] = d;
    const rel = gFrom.releasedUnits.filter((x) => units.has(x));
    if (rel.length) upd.releasedUnits = arrayUnion(...rel);
    for (const k of tests) if (gFrom.tests?.[k] && !gTo.tests?.[k]) upd[`tests.${k}`] = gFrom.tests[k];
    if (Object.keys(upd).length) batch.update(doc(db, "groups", to), upd);
  }
  batch.update(doc(db, "users", uid), { groupId: to });
  await batch.commit();
  return moved;
}

let loadingUsers = false;
async function loadAllUsers() {
  if (!T.user || loadingUsers) return;
  loadingUsers = true;
  await guard(async () => {
    const snap = await getDocs(collection(db, "users"));
    T.users = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    T.usersLoaded = true;
  });
  loadingUsers = false;
  T.usersLoaded = true;
  T.usersAt = Date.now();      // also after an error, so that the page does not retry in a loop
  render(true);
}

// Removing a student: their work first, the profile last (if something fails, the student is still listed and the teacher can try again).
// The sign-in account itself stays in Firebase Authentication; without a profile it cannot open any unit.
async function removeStudent(uid) {
  const st = T.users.find((u) => u.uid === uid);
  if (!st) return;
  const gname = T.groups.find((g) => g.id === st.groupId)?.name || st.groupId;
  if (!confirm(`Remove ${st.name} (${st.email}, group ${gname}) from the course?\n\nTheir profile and all their answers, marks and test attempts will be deleted. This cannot be undone.`)) return;
  await guard(async () => {
    const colls = ["submissions", "exerciseResults", "results", "testAttempts", "testResults"];
    const snaps = await Promise.all(colls.map((c) => getDocs(query(collection(db, c), where("uid", "==", uid)))));
    const refs = snaps.flatMap((sn, i) => sn.docs.map((d) => doc(db, colls[i], d.id)));
    let batch = writeBatch(db), n = 0;
    for (const r of refs) {
      batch.delete(r);
      if (++n % 400 === 0) { await batch.commit(); batch = writeBatch(db); }
    }
    await batch.commit();
    // the hero, the awards and the activity; before the game rules are published there is nothing to delete
    await Promise.all(["heroes", "heroAwards", "activity"].map((c) => deleteDoc(doc(db, c, uid)).catch(() => {})));
    await deleteDoc(doc(db, "users", uid));
    if (T.selected === uid) T.selected = null;
    toast(`${st.name} has been removed from the course.`);
    await loadAllUsers();
  });
}

async function createGroup() {
  await guard(async () => {
    const name = $("#g-name").value.trim();
    let code = $("#g-code").value.trim().toUpperCase();
    if (!name) throw new Error("Please enter a group name.");
    if (!code) {
      const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      code = "G-" + Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => abc[x % abc.length]).join("");
    }
    if (!/^[A-Z0-9-]{3,24}$/.test(code)) throw new Error("The code must be 3–24 characters: Latin letters, digits and hyphens.");
    if ((await getDoc(doc(db, "groups", code))).exists()) throw new Error("A group with this code already exists.");
    await setDoc(doc(db, "groups", code), { name, openUnits: [], releasedUnits: [], createdAt: serverTimestamp() });
    $("#g-name").value = ""; $("#g-code").value = "";
    document.activeElement?.blur();
    toast(`Group created. Code for students: ${code}`, 8000);
    loadAllUsers();
  });
}

// ================================================================== Timed tests
// Tests are described in course.json (unit.tests) and stored apart from the book:
// testContent/{unitId--testId} — questions; answerKeys/{unitId}.tests — keys.
async function loadTests() {
  if (T.testsLoading) return;
  T.testsLoading = true;
  const list = [];
  for (const u of T.units) {
    const k = await getDoc(doc(db, "answerKeys", u.id)).catch(() => null);
    for (const [tid, t] of Object.entries(k?.exists() ? k.data().tests || {} : {})) {
      list.push({ key: `${u.id}--${tid}`, unitId: u.id, testId: tid, title: t.title, minutes: t.minutes, keys: t.keys || {}, notes: t.notes || [] });
    }
  }
  T.tests = list; T.testsLoaded = true; T.testsLoading = false;
  render(true);
}

let attUnsub = null, attKey = "";
function subscribeAttempts() {
  const key = `${T.gid}|${T.testSel}`;
  if (key === attKey) return;
  attKey = key; attUnsub?.(); T.attempts = []; T.testRes = {};
  if (!T.gid || !T.testSel) return;
  const u1 = onSnapshot(query(collection(db, "testAttempts"), where("groupId", "==", T.gid), where("testKey", "==", T.testSel)),
    (snap) => { T.attempts = snap.docs.map((d) => d.data({ serverTimestamps: "estimate" })); render(); });
  const u2 = onSnapshot(query(collection(db, "testResults"), where("groupId", "==", T.gid), where("testKey", "==", T.testSel)),
    (snap) => { T.testRes = Object.fromEntries(snap.docs.map((d) => [d.data().uid, d.data()])); render(); });
  attUnsub = () => { u1(); u2(); };
  if (!T.testContent?.[T.testSel]) getDoc(doc(db, "testContent", T.testSel)).then((d) => { (T.testContent ??= {})[T.testSel] = d.data(); render(); });
}
setInterval(() => { if (route().tool === "tests" && T.testSel) render(); }, 5000);
// the questions stay open when the table above them is refreshed
document.addEventListener("toggle", (e) => { if (e.target.id === "test-keys") T.testKeys = e.target.open; }, true);

function viewTests() {
  const g = group();
  const head = pageHead("Teaching tools", "Tests", "Timed tests stay hidden from students until you open them for a group.");
  if (!g) return head + `<div class="box">First create a group in <a href="#tools/groups">Groups &amp; students</a>.</div>`;
  if (!T.testsLoaded) { loadTests(); return head + `<p class="muted">Loading…</p>`; }
  if (!T.tests.length) return head + `<div class="box">There are no tests in the course yet. Tests are added to a unit in the course file (<code>"tests"</code>) and imported in <a href="#tools/content">Course content</a>.</div>`;
  if (T.testSel) subscribeAttempts();
  const rows = T.tests.map((t) => {
    const cfg = g.tests?.[t.key];
    const u = T.units.find((x) => x.id === t.unitId);
    const status = cfg?.released ? `<span class="pill on">results shown</span>`
      : cfg?.open ? `<span class="pill warn">open now</span>`
      : cfg ? `<span class="pill off">closed</span>` : `<span class="pill off">hidden</span>`;
    return `<tr class="${T.testSel === t.key ? "sel" : ""}">
      <td><b>${esc(t.title)}</b><br><small class="muted">${u ? esc(unitLbl(u)) : esc(t.unitId)}</small></td>
      <td class="num">${t.minutes} min</td>
      <td>${status}</td>
      <td class="row">
        ${cfg?.open ? `<button class="btn small" data-act="test-close" data-key="${esc(t.key)}">Close</button>`
                    : `<button class="btn small good" data-act="test-open" data-key="${esc(t.key)}">${cfg ? "Open again" : "Open for the group"}</button>`}
        ${cfg?.released ? `<button class="btn small danger" data-act="test-unrelease" data-key="${esc(t.key)}">Hide results</button>`
                        : cfg ? `<button class="btn small" data-act="test-release" data-key="${esc(t.key)}">Check &amp; show results</button>` : ""}
        <button class="btn small" data-act="test-select" data-key="${esc(t.key)}">Details</button>
      </td></tr>`;
  }).join("");
  return head + `<table class="t"><tr><th>Test</th><th>Time</th><th>Group ${esc(g.name)}</th><th></th></tr>${rows}</table>
    ${T.testSel ? testDetail(g) : ""}`;
}

function testDetail(g) {
  const t = T.tests.find((x) => x.key === T.testSel);
  const c = T.testContent?.[T.testSel];
  if (!t) return "";
  const byUid = Object.fromEntries((T.attempts || []).map((a) => [a.uid, a]));
  const now = Date.now();
  const rows = T.students.map((st) => {
    const a = byUid[st.uid], r = T.testRes?.[st.uid];
    let status = `<span class="pill off">not started</span>`, time = "";
    if (a) {
      const start = a.startedAt?.toMillis?.() || now, end = start + t.minutes * 60000;
      if (a.status === "submitted") { status = `<span class="pill on">submitted</span>`; time = fmtTime(a.updatedAt); }
      else if (now < end && g.tests?.[t.key]?.open) { status = `<span class="pill warn">in progress</span>`; time = `${Math.ceil((end - now) / 60000)} min left`; }
      else { status = `<span class="pill on">time over</span>`; time = fmtTime(a.updatedAt); }
    }
    let prelim = "";
    if (a && c) {
      let sc = 0, mx = 0;
      for (const ex of testExercises(c)) { const gr = gradeExercise(ex, a.answers?.[ex.id], t.keys[ex.id]); if (isAuto(ex)) { sc += gr.score; mx += gr.max; } }
      prelim = `${sc} / ${mx}`;
    }
    const answered = a ? Object.values(a.answers || {}).reduce((n, ex) => n + Object.values(ex).filter((v) => String(v).trim()).length, 0) : 0;
    return `<tr><td><b>${esc(st.name)}</b></td><td>${status}</td><td>${a ? fmtTime(a.startedAt) : ""}</td><td>${time}</td>
      <td class="num">${a ? answered : ""}</td><td class="num">${prelim}</td><td class="num">${r ? `<b>${r.score} / ${r.max}</b>` : ""}</td>
      <td>${a ? `<button class="btn small" data-act="test-reset" data-uid="${esc(st.uid)}">Allow a new attempt</button>` : ""}</td></tr>`;
  }).join("");
  const blocks = [...(c?.exercises || [])];
  for (const note of [...t.notes].reverse()) blocks.splice(note.at, 0, { type: "teacher-note", html: note.html });
  const preview = c ? renderBlocks(blocks, (ex) => ({ key: t.keys[ex.id] || {}, readOnly: true })) : `<p class="muted">Loading…</p>`;
  return `<div class="box"><h2 style="margin-top:0">${esc(t.title)} <span class="muted" style="font-size:16px">· ${t.minutes} minutes · group ${esc(g.name)}</span></h2>
    <p class="muted">The table updates live. “Score” is preliminary; students see it only after “Check &amp; show results”.</p>
    <table class="t"><tr><th>Student</th><th>Status</th><th>Started</th><th>Time</th><th>Answered</th><th>Score</th><th>Released</th><th></th></tr>
    ${rows || `<tr><td colspan="8" class="muted">There are no students in this group yet.</td></tr>`}</table>
    <details id="test-keys" ${T.testKeys ? "open" : ""}><summary>Questions with keys</summary>${preview}</details></div>`;
}

const testExercises = (c) => (c?.exercises || []).filter((b) => b.type === "exercise");
// recordings of the test that are not on the site yet
async function missingAudio(key) {
  const c = (await getDoc(doc(db, "testContent", key))).data();
  const files = (c?.exercises || []).filter((b) => b.type === "audio").map((b) => b.src);
  const ok = await Promise.all(files.map((f) => fetch(f, { method: "HEAD", cache: "no-store" }).then((r) => r.ok, () => true)));
  return files.filter((_, i) => !ok[i]);
}
async function openTest(key) {
  const t = T.tests.find((x) => x.key === key);
  await guard(async () => {
    const missing = await missingAudio(key);
    if (missing.length && !confirm(`The recording for the listening part is not on the site yet: docs/${missing.join(", docs/")}.\nStudents will not be able to do that part. Open the test anyway?`)) return;
    if (!confirm(`Open “${t.title}” for the group now?\nEach student has ${t.minutes} minutes from the moment they click “Start the test”.`)) return;
    await updateDoc(doc(db, "groups", T.gid), {
      [`tests.${key}`]: { open: true, released: false, minutes: t.minutes, title: t.title, unitId: t.unitId, openedAt: serverTimestamp() },
    });
    T.testSel = key; subscribeAttempts();
    toast("The test is open. Students can see it in their sidebar.");
  });
}

async function releaseTest(key) {
  const t = T.tests.find((x) => x.key === key);
  await guard(async () => {
    const c = (await getDoc(doc(db, "testContent", key))).data();
    const atts = (await getDocs(query(collection(db, "testAttempts"), where("groupId", "==", T.gid), where("testKey", "==", key)))).docs.map((d) => d.data());
    if (!confirm(`Check the test and show the results?\nAttempts: ${atts.length}. The test will be closed for the group.`)) return;
    let batch = writeBatch(db), n = 0;
    for (const a of atts) {
      const items = {}; let score = 0, max = 0;
      for (const ex of testExercises(c)) {
        if (!isAuto(ex)) continue;
        const gr = gradeExercise(ex, a.answers?.[ex.id], t.keys[ex.id]);
        if (!T.showCorrect) for (const it of Object.values(gr.items)) delete it.correct;
        items[ex.id] = gr.items; score += gr.score; max += gr.max;
      }
      batch.set(doc(db, "testResults", `${key}__${a.uid}`), { uid: a.uid, groupId: T.gid, testKey: key, items, score, max, gradedAt: serverTimestamp() });
      if (++n % 400 === 0) { await batch.commit(); batch = writeBatch(db); }
    }
    batch.update(doc(db, "groups", T.gid), { [`tests.${key}.open`]: false, [`tests.${key}.released`]: true });
    await batch.commit();
    toast(`Checked: ${atts.length}. Students can see their results now.`);
  });
}
