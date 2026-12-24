// Правила в грамматике: есть в каждом разделе, свёрнуты, открываются и не закрываются при перерисовке.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/rules-fold.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-rules"; mkdirSync(SHOTS, { recursive: true });
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8"), mock = read("./mock-fb.js"), course = read("../content-private/course.json");
for (const u of JSON.parse(course).units) for (const s of u.sections) if (/^grammar/.test(s.id))
  assert.ok(s.blocks.some((b) => b.type === "html" && b.html.startsWith('<div class="rule">')), `${u.id}/${s.id}: нет правил`);
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } }), errors = [];
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message)); p.on("dialog", (d) => d.accept()); await p.goto(BASE + url); return p; };
const login = async (p, email, pass) => { await p.fill("#auth-form [name=email]", email); await p.fill("#auth-form [name=password]", pass); await p.click("#auth-submit"); };
const t = await page("/teacher.html");
await t.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "t@u.ru": { uid: "T1", password: "secret1" }, "a@m.ru": { uid: "S1", password: "pass123" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "T" }, "users/S1": { name: "Anna", email: "a@m.ru", groupId: "G" }, "groups/G": { name: "G", openUnits: ["u1"], releasedUnits: [], openSections: {} } }));
});
await t.reload(); await login(t, "t@u.ru", "secret1");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForSelector('#unit-nav .sb-uh[data-unit="u1"]');
const s = await page("/index.html#u1/grammar1"); await login(s, "a@m.ru", "pass123");
const isOpen = (p) => p.evaluate(() => document.querySelector("details.rule").open);
for (const [p, who, url] of [[t, "teacher", "/teacher.html"], [s, "student", "/index.html"]]) for (const sec of ["grammar1", "grammar2"]) {
  await p.goto(`${BASE}${url}#u1/${sec}`); await p.waitForSelector(sec === "grammar1" ? "#ex-gp1b" : "#ex-gc1b");
  assert.equal(await p.locator("details.rule").count(), 5); assert.equal(await p.locator("details.rule[open]").count(), 0); assert.equal(await p.locator("div.rule").count(), 0);
  assert.ok(await p.locator(".rule-b").first().isHidden());
  await p.locator(".page-h").first().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/${who}-${sec}-closed.png`, fullPage: false });
  await p.evaluate(() => document.querySelectorAll("details.rule").forEach((d) => (d.open = true)));
  for (let i = 0; i < 5; i++) await p.locator("details.rule").nth(i).screenshot({ path: `${SHOTS}/${who}-${sec}-${i}.png` });
  await p.evaluate(() => document.querySelectorAll("details.rule").forEach((d) => (d.open = false)));
  console.log("•", who, sec);
}
await t.goto(`${BASE}/teacher.html#u1/grammar1`); await s.goto(`${BASE}/index.html#u1/grammar1`);
for (const p of [t, s]) { await p.waitForSelector("#ex-gp1b"); await p.locator("summary.rule-h").first().click(); assert.ok(await isOpen(p)); await p.locator(".rule-b").first().waitFor(); }
await t.click('[data-act="check-ex"][data-ex="gp1b"]'); await t.waitForSelector('[data-act="uncheck-ex"][data-ex="gp1b"]'); await s.waitForTimeout(700);
assert.ok(await isOpen(t), "у преподавателя правило осталось открытым"); assert.ok(await isOpen(s), "у студента правило осталось открытым");
for (const p of [t, s]) { await p.locator("summary.rule-h").first().click(); assert.ok(!(await isOpen(p))); }
await s.setViewportSize({ width: 360, height: 780 }); await s.locator("summary.rule-h").nth(0).click(); await s.locator("details.rule").first().screenshot({ path: `${SHOTS}/phone.png` });
assert.deepEqual(errors, []); await browser.close(); console.log("OK");
