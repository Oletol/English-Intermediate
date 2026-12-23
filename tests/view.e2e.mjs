// Student view глазами выбранного студента, герой в Teacher's Edition, даты упражнений.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/view.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-view";
mkdirSync(SHOTS, { recursive: true });
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = readFileSync(new URL("../content-private/course.json", import.meta.url), "utf8");
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
const errors = [];
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(url + ": " + e.message)); p.on("dialog", (d) => d.accept()); await p.goto(BASE + url); return p; };
const step = (s) => console.log("•", s);
const raw = (p) => p.evaluate(() => localStorage.getItem("mock:db"));
const dbOf = async (p) => JSON.parse(await raw(p));
const shot = (p, n) => p.screenshot({ path: `${SHOTS}/${n}.png` });
const login = async (p, email, pass) => { await p.fill("#auth-form [name=email]", email); await p.fill("#auth-form [name=password]", pass); await p.click("#auth-submit"); };
const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);

const t = await page("/teacher.html");
await t.evaluate((day) => {
  const hero = (uid, hero) => ({ uid, hero, gear: {}, mount: "", bought: [], ranks: {}, portrait: 0 });
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" }, "anna@mail.ru": { uid: "S1", password: "pass123" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" }, "users/S1": { name: "Anna", email: "anna@mail.ru", groupId: "ANNA" }, "users/S2": { name: "Boris", email: "boris@mail.ru", groupId: "ANNA" },
    "users/S3": { name: "Clara", email: "clara@mail.ru", groupId: "CLARA" }, "groups/CLARA": { name: "Clara", openUnits: [], releasedUnits: [] },
    "groups/ANNA": { name: "Anna", openUnits: ["u1"], releasedUnits: [], openSections: {} },
    "heroes/S1": hero("S1", "elf-f"), "heroes/S2": hero("S2", "elf-m"), "activity/S2": { uid: "S2", days: { [day]: 45 } },
    "heroAwards/S2": { uid: "S2", speech: [{ id: "a", t: "fluency", n: 70, note: "", at: 1 }] } }));
}, day);
await t.reload(); await login(t, "teacher@uni.ru", "secret1");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForSelector('#unit-nav .sb-uh[data-unit="u1"]');

step("Выбор студента вверху меняет героя и ссылку Student view");
await t.selectOption("#ctx-student", "S2");
await t.goto(`${BASE}/teacher.html#tools/heroes`); await t.waitForSelector(".doll.elf-m");
assert.match(await t.textContent(".characterName"), /Boris/); await shot(t, "1-teacher-hero");
await t.click('[data-act="hero-select"][data-uid="S1"]'); await t.waitForSelector(".doll.elf-f");
assert.equal(await t.inputValue("#ctx-student"), "S1");
await t.selectOption("#ctx-student", "S2"); await t.waitForSelector(".doll.elf-m");

step("Student view открывает страницу студента и ничего не пишет");
const s = await page("/index.html"); await login(s, "anna@mail.ru", "pass123");
await s.waitForSelector("#hero-nav .sb-label"); assert.equal(await s.textContent("#hero-nav .sb-label"), "My Hero");
assert.ok(await s.locator("#view-as").isHidden());
const before = await raw(t);
await t.click("#student-view"); await t.waitForSelector(".doll.elf-m");
assert.match(await t.textContent(".characterName"), /Boris/); assert.match(await t.textContent("#crumb"), /My Hero/);
assert.equal(await t.locator("#view-as select").inputValue(), "S2"); await shot(t, "2-student-view-hero");
await t.click(".owned .socket >> nth=0"); await t.waitForSelector(".hero-toast"); 
await t.goto(`${BASE}/index.html?as=S2#hero/talents`); await t.click('[data-hero="talent"][data-id="speech"]'); await t.click('[data-hero="learn"]');
await t.goto(`${BASE}/index.html?as=S2#u1/grammar1`); await t.waitForSelector("#ex-gp1b");
assert.ok(await t.locator("#ex-gp1b [data-item]").first().isDisabled()); assert.ok(await t.locator("#submit-unit").isDisabled());
await t.waitForTimeout(1500); assert.equal(await raw(t), before, "просмотр не меняет базу");

step("Ответы студента видны сразу");
await t.selectOption("#view-as select", "S1"); await t.waitForFunction(() => location.search === "?as=S1"); await t.waitForSelector("#ex-gp1b");
await s.goto(`${BASE}/index.html#u1/grammar1`); const f = s.locator("#ex-gp1b [data-item]").first(); await f.waitFor();
const tag = await f.evaluate((e) => (e.tagName === "SELECT" ? "select" : e.type)); assert.notEqual(tag, "radio");
if (tag === "select") await f.selectOption({ index: 1 }); else await f.fill("have been");
const val = await f.inputValue();
await t.waitForFunction((v) => document.querySelector("#ex-gp1b [data-item]").value === v, val); await shot(t, "3-student-view-unit");
await t.click("#view-as a"); await t.waitForSelector(".ex-dates"); assert.equal(await t.inputValue("#ctx-student"), "S1"); assert.match(t.url(), /teacher\.html#u1\/grammar1/);

step("Даты: по одному упражнению, по странице, очистка, журнал");
const dates = async () => (await dbOf(t))["groups/ANNA"].dates?.u1 || {};
await t.fill('input[data-date="done"][data-dex="gp1b"]', "2026-12-20"); await t.waitForTimeout(150);
await t.click('[data-act="date-today"][data-kind="set"][data-ex="gp1b"]'); await t.waitForTimeout(150);
const today = await t.inputValue("#page-date");
assert.deepEqual((await dates()).gp1b, { done: "2026-12-20", set: today });
assert.equal(await t.inputValue('input[data-date="set"][data-dex="gp1b"]'), today);
await t.click('[data-act="date-page"][data-kind="done"]'); await t.waitForTimeout(200);
const d = await dates(); assert.equal(d.gp1b.done, "2026-12-20", "старая дата остаётся"); assert.ok(Object.values(d).filter((x) => x.done === today).length > 2);
await shot(t, "4-dates"); await t.locator(".ex-bar").nth(0).scrollIntoViewIfNeeded(); await t.locator(".ex-bar").nth(0).evaluate((e) => e.scrollIntoView({ block: "center" })); await shot(t, "4b-dates");
await t.goto(`${BASE}/teacher.html#tools/dates`); await t.waitForSelector(".day"); assert.equal(await t.locator(".day").count(), 2); await shot(t, "5-journal");
await t.goto(`${BASE}/teacher.html#u1/grammar1`); await t.waitForSelector(".ex-dates");
await t.fill('input[data-date="set"][data-dex="gp1b"]', ""); await t.waitForTimeout(150); assert.equal((await dates()).gp1b.set, "");

step("Без выбранного студента – список; студент с ?as видит только себя");
await t.goto(`${BASE}/index.html`); await t.waitForSelector('a[href="index.html?as=S3"]'); assert.ok(await t.locator("#hero-nav").isHidden()); await shot(t, "6-choose");
await s.goto(`${BASE}/index.html?as=S2`); await s.waitForSelector("#hero-nav .hero-mini"); assert.equal(await s.textContent("#me-name"), "Anna"); assert.ok(await s.locator("#view-as").isHidden());
await t.setViewportSize({ width: 390, height: 844 });
for (const u of ["index.html?as=S1#hero/character", "teacher.html#u1/grammar1"]) { await t.goto(`${BASE}/${u}`); await t.waitForTimeout(700); assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${u}: нет прокрутки вбок`); await shot(t, "m-" + u.split(".")[0]); }
assert.deepEqual(errors, []);
await browser.close();
console.log("✓ view.e2e");
