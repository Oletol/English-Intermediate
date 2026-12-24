// Герой: выбор персонажа, опыт после проверки, таланты, снаряжение, награды преподавателя.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/hero.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-hero";
mkdirSync(SHOTS, { recursive: true });
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = readFileSync(new URL("../content-private/course.json", import.meta.url), "utf8");
const W = JSON.parse(course).units.find((u) => u.id === "u1");
const first = (a) => (Array.isArray(a) ? a[0] : a);
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
await ctx.route("https://api.languagetool.org/**", (r) => r.fulfill({ contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"matches":[]}' }));
const errors = [];
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(url + ": " + e.message)); p.on("dialog", (d) => d.accept()); await p.goto(BASE + url); return p; };
const step = (s) => console.log("•", s);
const dbOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));
const shot = (p, n) => p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });

const t = await page("/teacher.html");
await t.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" }, "anna@mail.ru": { uid: "S1", password: "pass123" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" }, "users/S1": { name: "Anna", email: "anna@mail.ru", groupId: "ANNA" },
    "groups/ANNA": { name: "Anna", openUnits: ["u1", "w1"], releasedUnits: [], openSections: { w1: ["s1e14"] } } }));
});
await t.reload();
await t.fill("#auth-form [name=email]", "teacher@uni.ru"); await t.fill("#auth-form [name=password]", "secret1"); await t.click("#auth-submit");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForSelector('#watch-nav .sb-uh[data-unit="w1"]');

step("Юнит, импортированный до игры, получает указатель упражнений сам");
assert.ok((await dbOf(t))["units/u1"].game.ex.gp1b, "импорт пишет указатель");
await t.evaluate(() => { const d = JSON.parse(localStorage.getItem("mock:db")); delete d["units/u1"].game; localStorage.setItem("mock:db", JSON.stringify(d)); });
await t.reload();
await t.waitForFunction(() => JSON.parse(localStorage.getItem("mock:db"))["units/u1"].game?.ex?.gp1b);

step("Выбор персонажа");
const s = await page("/index.html");
await s.fill("#auth-form [name=email]", "anna@mail.ru"); await s.fill("#auth-form [name=password]", "pass123"); await s.click("#auth-submit");
await s.click(".hero-invite a"); await s.waitForSelector(".picker"); await shot(s, "1-picker");
assert.ok(await s.locator('[data-hero="choose"]').isDisabled());
await s.click('[data-hero="pick"][data-id="elf-m"]'); await s.click('[data-hero="choose"]');
await s.waitForSelector(".doll.elf-m"); await s.waitForSelector(".hero-mini .hero-face");

step("Ответы ждут проверки, опыта ещё нет");
const exs = W.sections.find((x) => x.id === "grammar1").blocks.filter((b) => b.type === "exercise" && !b.old);
await s.goto(`${BASE}/index.html#u1/grammar1`); await s.waitForSelector("#ex-gp1b");
const sel = (ex, it) => `[data-ex="${ex}"][data-item="${it}"]`;
for (const ex of exs) for (const it of ex.items) {
  const v = ex.kind === "open" ? "The Hadza are living near the lake and they have been hunting there for years. ".repeat(ex.minWords ? 7 : 1) : first(it.answer);
  if (ex.kind === "mcq") await s.check(`${sel(ex.id, it.id)}[value=${v}]`); else if (ex.kind === "match" && ex.display !== "letters") await s.selectOption(sel(ex.id, it.id), v); else await s.fill(sel(ex.id, it.id), v);
}
await s.waitForTimeout(1500);
await s.goto(`${BASE}/index.html#hero/character`); await s.waitForSelector(".wait");
assert.match(await s.textContent(".characterName"), /Level 1/);
const act = (await dbOf(s))["activity/S1"];
assert.ok(Object.values(act.days)[0] > 40, "ответы дня посчитаны");
await s.waitForTimeout(900);

step("Проверка приносит опыт, уровень и находку");
const checkOne = async (ex) => {
  await t.goto(`${BASE}/teacher.html#u1/grammar1`);
  const b = `[data-act="${ex.kind === "open" ? "check-writing" : "check-ex"}"][data-ex="${ex.id}"]`;
  await t.waitForSelector(b); await t.click(b);
  await t.waitForFunction(([id, open]) => { const g = JSON.parse(localStorage.getItem("mock:db"))["groups/ANNA"]; return ((open ? g.feedbackEx : g.releasedEx)?.u1 || []).includes(id); }, [ex.id, ex.kind === "open"]);
};
await s.goto("about:blank"); await checkOne(exs[0]);
await s.goto(`${BASE}/index.html#u1/grammar1`); await s.waitForSelector(".hero-toast");
assert.match(await s.textContent(".hero-toast"), /\+\d+ XP\d+ more exercises to (Rune Craft|Time Weaver) I$/, "сообщение при входе"); await shot(s, "1b-award");
step("Герой в шапке и таланты разделов");
assert.match(await s.textContent("#hero-chip"), /Level 1/);
assert.match(await s.textContent("#sec-talents"), /Rune Craft1 \/ 14 to Rune Craft I/);
assert.equal(await s.getAttribute('#unit-nav a[href="#u1/grammar1"] .skill-ic', "title"), "Rune Craft: grammar");
assert.equal(await s.getAttribute('#unit-nav a[href="#u1/speaking"] .skill-ic', "title"), "Silver Tongue: speaking");
step("Строка над упражнением: навык, опыт, дата домашнего задания");
const goal = (id) => s.textContent(`[data-goal="${id}"]`);
assert.match(await goal(exs[0].id), /Time Weaver tenses\+\d+ XP$/); assert.match(await goal(exs[1].id), /Time Weaver tensesup to \d+ XP$/);
await t.evaluate((id) => { const d = JSON.parse(localStorage.getItem("mock:db")); d["groups/ANNA"].dates = { u1: { [id]: { set: "2026-12-24" } } }; localStorage.setItem("mock:db", JSON.stringify(d)); }, exs[1].id);
await s.reload(); await s.waitForFunction((id) => /Homework set 24 Dec/.test(document.querySelector(`[data-goal="${id}"]`)?.textContent), exs[1].id);
await s.waitForTimeout(900); await s.screenshot({ path: `${SHOTS}/1c-goal.png` }); await s.locator(`#ex-${exs[1].id}`).scrollIntoViewIfNeeded(); await s.screenshot({ path: `${SHOTS}/1d-goal.png` });
await s.setViewportSize({ width: 390, height: 844 }); await s.waitForTimeout(600); await s.locator(`[data-goal="${exs[1].id}"]`).scrollIntoViewIfNeeded(); await s.screenshot({ path: `${SHOTS}/1e-goal.png` }); await s.setViewportSize({ width: 1440, height: 950 });
await s.click("#hero-chip"); await s.waitForSelector(".characterName");
for (const ex of exs.slice(1)) await checkOne(ex);
await s.waitForSelector(".hero-toast.big", { timeout: 5000 }); assert.match(await s.textContent(".hero-toast.big"), /^2Level 2!.*Chapter complete: Grammar in use/, "щит с уровнем и пройденная глава"); await shot(s, "2-level-up");
assert.doesNotMatch(await s.textContent(".characterName"), /Level 1 /);
await s.goto(`${BASE}/index.html#hero/treasury`); await s.waitForSelector("text=Hourglass");

step("Талант закрыт, пока мал уровень и мало заданий");
await s.goto(`${BASE}/index.html#hero/talents`); await s.click('[data-hero="talent"][data-id="grammar"]');
assert.match(await s.textContent(".studyInfo"), /Reach level 3 or/); assert.equal(await s.locator('[data-hero="learn"]').count(), 0); await shot(s, "2b-closed");
await s.click('[data-hero="talent"][data-id="grammar"]');
await t.evaluate(() => { const d = JSON.parse(localStorage.getItem("mock:db")); d["heroAwards/S1"] = { uid: "S1", quests: { big: { title: "Long journey", xp: 3000, relic: 1, done: true, at: 1 } } }; localStorage.setItem("mock:db", JSON.stringify(d)); });

step("Таланты: сначала основной, потом развилка");
await s.goto(`${BASE}/index.html#hero/talents`);
await s.reload(); await s.waitForSelector("text=6 free points");
await s.click('[data-hero="talent"][data-id="tenses"]');
assert.match(await s.textContent(".studyInfo"), /First learn “Rune Craft”/);
await s.click('[data-hero="talent"][data-id="grammar"]'); await s.click('[data-hero="learn"][data-id="grammar"]');
await s.waitForSelector('.learnt[data-id="grammar"]');
await s.click('[data-hero="talent"][data-id="tenses"]'); await s.click('[data-hero="learn"][data-id="tenses"]');
await s.waitForSelector('.learnt[data-id="tenses"]'); await shot(s, "3-talents");

step("Очки за речь и квест от преподавателя");
await t.goto(`${BASE}/teacher.html#tools/heroes`); await t.waitForSelector("#sp-n");
await t.selectOption("#sp-n", "3"); await t.click('[data-act="hero-speech"]');
await t.waitForSelector('[data-act="hero-speech-del"]');
await t.fill("#q-title", "Tell me about an episode"); await t.fill("#q-xp", "200"); await t.selectOption("#q-relic", "6"); await t.click('[data-act="hero-quest"]');
await s.goto(`${BASE}/index.html#hero/quests`); await s.waitForSelector("text=Tell me about an episode");
await t.waitForSelector('[data-act="hero-quest-done"]'); await t.click('[data-act="hero-quest-done"]');
await s.waitForSelector(".quest.done >> text=Tell me about an episode"); await shot(s, "4-quests");
await t.waitForSelector("text=Not done after all"); await shot(t, "5-teacher");

step("Доработанный текст");
await s.goto(`${BASE}/index.html#u1/grammar1`); const w = exs.find((e) => e.minWords);
await s.fill(sel(w.id, w.items[0].id), "They have been living near the lake for years and they are still hunting there. ".repeat(8)); await s.waitForTimeout(1400);
await t.goto(`${BASE}/teacher.html#u1/grammar1`); await t.waitForSelector(`[data-act="check-writing"][data-ex="${w.id}"]`); await t.click(`[data-act="check-writing"][data-ex="${w.id}"]`);
await t.waitForFunction((id) => JSON.parse(localStorage.getItem("mock:db"))["exerciseResults/u1__S1"].rev?.[id] === 1, w.id);

step("Снаряжение, покупка, маунты, портреты");
await s.goto(`${BASE}/index.html#hero/character`); await s.waitForSelector(".owned .socket");
assert.equal(await s.locator('.owned [data-id="head:0"]').count(), 0, "вещь не достаётся сама");
await s.goto(`${BASE}/index.html#hero/shop`);
for (const k of ["head:0", "boots:0", "belt:0", "weapon:1"]) { await s.click(`[data-hero="shop"][data-id="${k.split(":")[0]}"]`); await s.click(`[data-hero="buy"][data-id="${k}"]`); await s.waitForSelector(`[data-hero="wear"][data-id="${k}"]`); }
assert.ok(await s.locator('[data-hero="buy"][data-id="weapon:11"]').isDisabled());
await s.goto(`${BASE}/index.html#hero/character`);
for (const k of ["head:0", "boots:0", "belt:0", "weapon:1"]) { await s.click(`.owned [data-id="${k}"]`); await s.waitForSelector(`.owned .hasGear[data-id="${k}"]`); }
await s.goto(`${BASE}/index.html#hero/shop`); await s.click('[data-hero="shop"][data-id="chest"]');
await s.click('[data-hero="buy"][data-id="chest:0"], [data-hero="wear"][data-id="chest:0"]'); await s.waitForTimeout(200);
if (!(await dbOf(s))["heroes/S1"].gear.chest) await s.locator('[data-hero="wear"][data-id="chest:0"]').click();
await s.waitForSelector("text=Take off"); await shot(s, "6-shop");
await s.goto(`${BASE}/index.html#hero/mounts`); await s.waitForSelector(".steedCard"); assert.equal(await s.locator(".steedCard").count(), 12); await shot(s, "7-mounts");
await s.goto(`${BASE}/index.html#hero/portraits`); await s.click('[data-hero="portrait"][data-id="1"]'); await s.waitForSelector('.face.on[data-id="1"]'); await shot(s, "8-portraits");
await s.goto(`${BASE}/index.html#hero/character`); await s.waitForTimeout(600); await shot(s, "9-character");

step("Карта, хранитель юнита, взрослый питомец");
await s.goto(`${BASE}/index.html#hero/map`); await s.waitForSelector(".worldMap");
assert.equal(await s.locator(".stop").count(), 12); assert.equal(await s.locator("a.stop.here").count(), 1);
assert.match(await s.textContent(".guardian"), /Keeper of the Shared House.*meets you at the unit test/s); await shot(s, "10-map");
await t.evaluate(() => { const d = JSON.parse(localStorage.getItem("mock:db")); d["groups/ANNA"].tests = { "u1--final": { unitId: "u1", title: "Unit test", minutes: 40, open: true, released: false } };
  Object.assign(d["heroes/S1"], { bought: [...d["heroes/S1"].bought, "friend:0"], gear: { ...d["heroes/S1"].gear, friend: 0 } }); d["heroAwards/S1"].quests.huge = { title: "The long road", xp: 6000, relic: 2, done: true, at: 2 }; localStorage.setItem("mock:db", JSON.stringify(d)); });
await s.goto("about:blank"); await s.goto(`${BASE}/index.html#hero/map`);
await s.waitForSelector('.guardian a[href="#test/u1--final"]');
await s.waitForSelector(".hero-toast.big"); assert.match(await s.textContent(".hero-toast.big"), /Your owlet has grown up. Meet your owl!/);
await s.goto(`${BASE}/index.html#hero/quests`); await s.waitForSelector(".guardFace"); await shot(s, "11-boss");
await s.goto(`${BASE}/index.html#hero/shop`); await s.click('[data-hero="shop"][data-id="scene"]'); await s.waitForSelector(".piece.place"); await shot(s, "12-locations");
await s.click('[data-hero="shop"][data-id="friend"]'); await s.waitForSelector("text=Fully grown"); await shot(s, "13-pets");
await s.setViewportSize({ width: 390, height: 844 });
for (const p of ["map", "character", "talents", "quests", "shop", "mounts", "treasury", "portraits"]) {
  await s.goto(`${BASE}/index.html#hero/${p}`); await s.waitForTimeout(250);
  assert.ok(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p}: нет прокрутки вбок`);
  if (["map", "character", "talents"].includes(p)) await shot(s, `m-${p}`);
}
await s.goto(`${BASE}/index.html#u1/vocabulary2`); await s.waitForSelector(".skill-chip");
assert.ok(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "раздел: нет прокрутки вбок"); await s.screenshot({ path: `${SHOTS}/m-section.png` });

step("Новый выбор персонажа с разрешения преподавателя");
await t.goto(`${BASE}/teacher.html#tools/heroes`); await t.waitForSelector('[data-act="hero-reset"]:not([disabled])'); await t.click('[data-act="hero-reset"]');
await s.goto(`${BASE}/index.html#hero`); await s.waitForSelector(".picker");
assert.equal(await s.locator(".pick").count(), 8);
assert.ok(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "выбор героя: нет прокрутки вбок"); await shot(s, "m-picker");
await s.click('[data-hero="pick"][data-id="foxfolk-f"]'); await s.click('[data-hero="choose"]'); await s.waitForSelector(".doll.foxfolk-f .layer-boots");
await s.goto(`${BASE}/index.html#hero/portraits`); await s.waitForSelector("text=Library night"); assert.equal(await s.locator("text=Wanderer").count(), 0, "у новых героев свои названия портретов"); await shot(s, "m-portraits");
assert.deepEqual(errors, []);
await browser.close();
console.log("✓ hero.e2e");
