// Итоговый тест Unit 1: импорт, хранительница, предупреждение о записи, прохождение, проверка, результат.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/unit-test.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { firstKey } from "../docs/js/common.js";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-ut", KEY = "u1--final";
mkdirSync(SHOTS, { recursive: true });
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = readFileSync(new URL("../content-private/course.json", import.meta.url), "utf8");
const TEST = JSON.parse(course).units.find((u) => u.id === "u1").tests.find((t) => t.id === "final");
const exs = TEST.exercises.filter((b) => b.type === "exercise"), points = exs.reduce((n, b) => n + b.items.length, 0);
const mp3 = readFileSync(new URL("../docs/media/u1/u1-listening-1.mp3", import.meta.url));
let recorded = false;   // есть ли на сайте запись для аудирования
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
await ctx.route("**/u1-test-listening.mp3", (r) => (recorded ? r.fulfill({ contentType: "audio/mpeg", body: mp3 }) : r.fulfill({ status: 404 })));
const errors = [], dialogs = [];
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(url + ": " + e.message)); p.on("dialog", (d) => { dialogs.push(d.message()); /not on the site yet/.test(d.message()) ? d.dismiss() : d.accept(); }); await p.goto(BASE + url); return p; };
const step = (s) => console.log("•", s);
const dbOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));
const login = async (p, email, pass) => { await p.fill("#auth-form [name=email]", email); await p.fill("#auth-form [name=password]", pass); await p.click("#auth-submit"); };
const sel = (ex, it) => `[data-ex="${ex}"][data-item="${it}"]`;

const t = await page("/teacher.html");
await t.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" }, "anna@mail.ru": { uid: "S1", password: "pass123" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" }, "users/S1": { name: "Anna", email: "anna@mail.ru", groupId: "ANNA" },
    "groups/ANNA": { name: "Anna", openUnits: ["u1"], releasedUnits: [] },
    "heroes/S1": { uid: "S1", hero: "elf-f", gear: {}, mount: "", bought: [], ranks: {}, portrait: 0 } }));
});
await t.reload(); await login(t, "teacher@uni.ru", "secret1");

step("Импорт: ключи и сценарий записи не попадают к студенту");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForFunction((k) => JSON.parse(localStorage.getItem("mock:db"))["testContent/" + k], KEY);
const pub = JSON.stringify((await dbOf(t))["testContent/" + KEY]);
assert.ok(!pub.includes('"answer"') && !pub.includes("ashamed of her wallpaper"));

step("До открытия хранительница ждёт");
const s = await page("/index.html"); await login(s, "anna@mail.ru", "pass123"); await s.waitForSelector("#hero-nav .hero-mini");
await s.goto(`${BASE}/index.html#hero/map`); await s.waitForSelector(".guardian");
assert.equal(await s.locator(".guardian a").count(), 0);

step("Без записи преподаватель получает предупреждение, тест не открывается");
await t.click('a[href="#tools/tests"]'); await t.waitForSelector(`[data-act="test-open"][data-key="${KEY}"]`);
await t.click(`[data-act="test-open"][data-key="${KEY}"]`); await t.waitForTimeout(500);
assert.match(dialogs.join("\n"), /u1-test-listening\.mp3/); assert.ok(!(await dbOf(t))["groups/ANNA"].tests);
recorded = true;
await t.click(`[data-act="test-open"][data-key="${KEY}"]`);
await t.waitForSelector(`[data-act="test-close"][data-key="${KEY}"]`);
await t.waitForSelector("details"); await t.click("#view details summary"); assert.match(await t.textContent("#view details"), /ashamed of her wallpaper/);
await t.waitForTimeout(5600); assert.ok(await t.locator("#view details").evaluate((e) => e.open), "список вопросов не закрывается сам");

step("Хранительница ведёт к тесту, студент отвечает");
await s.click(".guardian a"); await s.click("#start-test"); await s.waitForSelector("#test-timer");
await s.evaluate(() => { document.querySelector("#content audio").dataset.mark = "1"; });
for (const ex of exs) for (const [k, it] of ex.items.entries()) {
  const right = firstKey(it.answer), bad = k === 0;   // в каждой части ошибка в первом вопросе
  if (ex.kind === "mcq") await s.check(`${sel(ex.id, it.id)}[value=${bad ? (right === "A" ? "B" : "A") : right}]`);
  else if (it.choices) await s.selectOption(sel(ex.id, it.id), bad ? it.choices.find((x) => x !== right) : right);
  else await s.fill(sel(ex.id, it.id), bad ? "zzz" : right);
}
await s.evaluate(() => document.activeElement.blur()); await s.waitForTimeout(1500);
assert.equal(await s.locator('audio[data-mark="1"]').count(), 1, "сохранение не прерывает запись");
await s.screenshot({ path: `${SHOTS}/test.png`, fullPage: true });
await s.setViewportSize({ width: 390, height: 844 }); await s.waitForTimeout(300);
assert.equal(await s.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "прокрутка вбок");
await s.setViewportSize({ width: 1280, height: 900 });
await s.reload(); await s.waitForSelector("#test-timer"); assert.equal(await s.locator(sel("ut2", "2")).inputValue(), "suspicious", "ответы не теряются при обновлении");
await s.click("#submit-test"); await s.waitForSelector(".ub-sub");

step("Проверка и результат");
await t.click(`[data-act="test-release"][data-key="${KEY}"]`);
await s.waitForSelector(".ub-res", { timeout: 6000 });
assert.match(await s.textContent(".ub-res"), new RegExp(`${points - exs.length} / ${points}`));
const res = (await dbOf(s))[`testResults/${KEY}__S1`]; assert.deepEqual(Object.keys(res.items).sort(), exs.map((e) => e.id).sort());
await s.waitForSelector(".ex-score"); await s.goto(`${BASE}/index.html#hero/map`); await s.waitForSelector("text=You have passed the test and won 1 talent point.");
await s.locator(".guardian").screenshot({ path: `${SHOTS}/guardian.png` });
assert.deepEqual(errors, []);
await browser.close();
console.log("✓ unit-test.e2e");
