// Перенос студента в другую группу: ответы, результаты и доступ к сериям переходят вместе с ним.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/watch.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-move";
mkdirSync(SHOTS, { recursive: true });
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = readFileSync(new URL("../content-private/course.json", import.meta.url), "utf8");
const C = JSON.parse(course);
const W0 = C.units.find((u) => u.id === "w1");
const EP = "s1e11";
const W = { sections: W0.sections.filter((x) => x.id === EP) };
const keyOf = (id) => W.sections.flatMap((s) => s.blocks).find((b) => b.id === id);
const first = (a) => (Array.isArray(a) ? a[0] : a);

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
await ctx.route("https://api.languagetool.org/**", (r) => r.fulfill({ contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"matches":[]}' }));
const errors = [];
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(url + ": " + e.message)); p.on("dialog", (d) => d.accept()); await p.goto(BASE + url); return p; };
const step = (s) => console.log("•", s);
const sel = (ex, it) => `[data-ex="${ex}"][data-item="${it}"]`;

const t = await page("/teacher.html");
await t.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" } }));
});
await t.reload();
await t.fill("#auth-form [name=email]", "teacher@uni.ru");
await t.fill("#auth-form [name=password]", "secret1");
await t.click("#auth-submit");
await t.waitForSelector("#tool-nav .sb-item");

step("Импорт course.json");
await t.click('a[href="#tools/content"]');
await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]");
await t.waitForSelector('#watch-nav .sb-uh[data-unit="w1"]');

step("Две группы, студент регистрируется не в той");
await t.click('a[href="#tools/groups"]');
await t.waitForSelector("#g-name");
for (const [name, code] of [["Tutoring", "tutor"], ["Sergey", "sergey"]]) {
  await t.fill("#g-name", name); await t.fill("#g-code", code);
  await t.click("[data-act=create-group]");
  await t.waitForSelector(`code:text('${code.toUpperCase()}')`);
}
const s = await page("/index.html");
await s.click("[data-mode=register]");
await s.fill("[name=name]", "Sergey Petrov");
await s.fill("[name=email]", "sergey@mail.ru");
await s.fill("[name=password]", "pass123");
await s.fill("[name=group]", "tutor");
await s.click("#auth-submit");
await s.waitForSelector("text=No units are open yet");

step("В группе Tutoring открыта серия, студент отвечает, одно упражнение проверено");
await t.selectOption("#ctx-group", "TUTOR");
await t.click('a[href="#tools/access"]');
await t.click(`[data-act=toggle-sec][data-unit=w1][data-sec=${EP}]`);
const ex = W.sections[0].blocks.find((b) => b.type === "exercise" && b.kind !== "open" && b.kind !== "mcq" && b.kind !== "match");
const ex2 = W.sections[0].blocks.filter((b) => b.type === "exercise" && b.kind !== "open" && b.kind !== "mcq" && b.kind !== "match")[1];
await s.goto(`${BASE}/index.html#w1/${EP}`); await s.waitForSelector(`#ex-${ex.id}`);
await s.fill(sel(ex.id, ex.items[0].id), first(ex.items[0].answer));
await s.fill(sel(ex2.id, ex2.items[0].id), "draft answer");
await s.locator("#save-state", { hasText: /saved/i }).waitFor({ timeout: 5000 });
await s.waitForTimeout(1200);
await t.goto(`${BASE}/teacher.html#w1/${EP}`);
await t.waitForSelector(`[data-act="check-ex"][data-ex="${ex.id}"]`);
await t.click(`[data-act="check-ex"][data-ex="${ex.id}"]`);
await s.waitForSelector(`#ex-${ex.id} .ex-score`, { timeout: 5000 });

step("Перенос в группу Sergey");
await t.goto(`${BASE}/teacher.html#tools/groups`);
await t.click("[data-act=load-users]");
await t.waitForSelector("select[data-move]");
await t.selectOption("select[data-move]", "SERGEY");
await t.waitForFunction(() => Object.entries(JSON.parse(localStorage.getItem("mock:db"))).some(([k, v]) => k.startsWith("users/") && v.groupId === "SERGEY"), null, { timeout: 5000 }).catch(async (e) => { console.log("ERR", errors, await t.textContent("body").then((x) => x.slice(-400))); throw e; });
let mdb = await t.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));
const uid = Object.keys(mdb).find((k) => k.startsWith("users/")).split("/")[1];
assert.equal(mdb[`users/${uid}`].groupId, "SERGEY");
assert.equal(mdb[`submissions/w1__${uid}`].groupId, "SERGEY", "ответы перенесены");
assert.equal(mdb[`exerciseResults/w1__${uid}`].groupId, "SERGEY", "результаты перенесены");
assert.deepEqual(mdb["groups/SERGEY"].openSections.w1, [EP], "серия открыта в новой группе");
assert.ok(mdb["groups/SERGEY"].releasedEx.w1.includes(ex.id), "проверенное упражнение осталось проверенным");

step("Преподаватель видит ответы в группе Sergey, студент – свою серию и результат");
await t.selectOption("#ctx-group", "SERGEY");
await t.goto(`${BASE}/teacher.html#w1/${EP}`);
await t.waitForSelector("#view-who");
assert.ok((await t.textContent("#view-who")).includes("Sergey Petrov"));
await t.waitForFunction(([e, i]) => document.querySelector(`#view [data-ex="${e}"][data-item="${i}"]`)?.value === "draft answer", [ex2.id, ex2.items[0].id], { timeout: 5000 });
await s.reload();
await s.waitForSelector(`#ex-${ex.id} .ex-score`, { timeout: 5000 });
await s.fill(sel(ex2.id, ex2.items[1].id), "after move");
await s.locator("#save-state", { hasText: /saved/i }).waitFor({ timeout: 5000 });
assert.deepEqual(errors, []);
await browser.close();
console.log("\nПЕРЕНОС СТУДЕНТА: ВСЕ ШАГИ ПРОЙДЕНЫ");
