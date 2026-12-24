// Teacher's Edition показывает то же, что видит выбранный студент: таланты, строка над заданием, карточки с транскрипцией.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/same-view.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { IPA } from "../docs/js/ipa.js";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-same"; mkdirSync(SHOTS, { recursive: true });
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const mock = read("./mock-fb.js"), course = read("../content-private/course.json"), step = (s) => console.log("•", s);

step("У каждой карточки со словом есть транскрипция");
const none = JSON.parse(course).units.flatMap((u) => u.sections.flatMap((s) => s.blocks)).filter((b) => b.type === "flashcards" && b.style !== "discussion").flatMap((b) => b.cards).filter((c) => !c.ipa && !IPA[c.front]);
assert.deepEqual(none.map((c) => c.front), []);

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
const errors = [];
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(url + ": " + e.message)); p.on("dialog", (d) => d.accept()); await p.goto(BASE + url); return p; };
const t = await page("/teacher.html");
await t.evaluate(() => {
  const hero = (uid, hero) => ({ uid, hero, gear: {}, mount: "", bought: [], ranks: {}, portrait: 0 });
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" }, "users/S1": { name: "Anna", email: "a@mail.ru", groupId: "G" }, "users/S2": { name: "Boris", email: "b@mail.ru", groupId: "G" },
    "groups/G": { name: "G", openUnits: ["u1"], releasedUnits: [], openSections: {}, dates: { u1: { gp1b: { set: "2026-12-20" } } } }, "heroes/S1": hero("S1", "elf-f") }));
});
await t.reload(); await t.fill("#auth-form [name=email]", "teacher@uni.ru"); await t.fill("#auth-form [name=password]", "secret1"); await t.click("#auth-submit");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForSelector('#unit-nav .sb-uh[data-unit="u1"]');
const lines = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-goal]")].map((n) => [n.dataset.goal, n.textContent])));
const chips = (p) => p.evaluate(() => [...document.querySelectorAll("#sec-talents .skill-chip")].map((n) => n.textContent));
const s = await page("/index.html?as=S1#u1/grammar1");
await s.fill("#auth-form [name=email]", "teacher@uni.ru"); await s.fill("#auth-form [name=password]", "secret1"); await s.click("#auth-submit"); await s.waitForSelector(".goal-skill");

for (const sec of ["grammar1", "vocabulary", "reading", "speaking", "writing"]) {
  step(`Раздел ${sec}: строки совпадают`);
  await t.goto(`${BASE}/teacher.html#u1/${sec}`); await s.goto(`${BASE}/index.html?as=S1#u1/${sec}`);
  for (const p of [t, s]) await p.waitForFunction(() => document.querySelector(".goal-skill") && document.querySelector("#sec-talents .skill-chip"));
  await t.waitForTimeout(300);
  const a = await lines(t), b = await lines(s);
  assert.ok(Object.keys(b).length > 1); assert.deepEqual(a, b); assert.deepEqual(await chips(t), await chips(s));
  if (sec === "grammar1") { assert.match(a.gp1b, /Homework set/); await t.locator("#ex-gp1b").scrollIntoViewIfNeeded(); await t.screenshot({ path: `${SHOTS}/t-goal.png` }); }
  if (sec === "vocabulary") for (const [p, n] of [[t, "t"], [s, "s"]]) {
    assert.match(await p.locator(".fc-front .ipa").first().textContent(), /^\/.+\/$/);
    await p.locator(".fc").first().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/${n}-card.png` });
    await p.click(".fc-card"); await p.waitForTimeout(600); await p.locator(".fc").first().screenshot({ path: `${SHOTS}/${n}-back.png` });
  }
}

step("Проверка упражнения меняет опыт у преподавателя; ответы студента страницу не перерисовывают");
await t.goto(`${BASE}/teacher.html#u1/grammar1`); await t.waitForSelector("#ex-gp1b");
await t.evaluate(() => { document.querySelector("#ex-gp1b").dataset.keep = "1"; });
const set = (upd) => t.evaluate(async (upd) => { const f = await import(document.querySelector('script[src*="teacher.js"]') ? "./js/fb.js?v=" + document.querySelector('script[src*="teacher.js"]').src.split("v=")[1] : ""); for (const [k, v] of Object.entries(upd)) { const [c, id] = k.split("/"); await f.setDoc(f.doc(f.db, c, id), v); } }, upd);
await set({ "submissions/u1__S1": { uid: "S1", unitId: "u1", groupId: "G", status: "draft", answers: { gp1b: { 1: "x", 2: "y" } } } });
await t.waitForTimeout(400); assert.match((await lines(t)).gp1b, /up to \d+ XP/);
assert.equal(await t.getAttribute("#ex-gp1b", "data-keep"), "1");
await t.click('[data-act="check-ex"][data-ex="gp1b"]'); await t.waitForFunction(() => /\+\d+ XP/.test(document.querySelector('[data-goal="gp1b"]').textContent));

step("Другой студент без героя: строка без опыта, без талантов; «Only my own answers» работает");
await t.selectOption("#ctx-student", "S2"); await t.waitForTimeout(400);
assert.ok(!/XP/.test((await lines(t)).gp1b)); assert.equal((await chips(t)).length, 0);
await t.selectOption("#view-who", "me"); await t.waitForTimeout(400); assert.ok((await lines(t)).gp1b.length > 3);
await t.selectOption("#ctx-student", "S1"); await t.waitForSelector("#sec-talents .skill-chip");
await t.click("#sec-talents .skill-chip"); await t.waitForSelector(".doll.elf-f");
assert.deepEqual(errors, []);
await browser.close(); console.log("OK");
