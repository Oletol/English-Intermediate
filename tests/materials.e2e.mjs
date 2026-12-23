// Вопросы для обсуждения с кнопкой Done, старые упражнения, запись речи, статистика, целое аудио при автосохранении.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/materials.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-mat";
mkdirSync(SHOTS, { recursive: true });
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = readFileSync(new URL("../content-private/course.json", import.meta.url), "utf8");
const C = JSON.parse(course), U = C.units.find((u) => u.id === "u1");

// содержание: после каждого действующего упражнения 3–4 вопроса
let n = 0;
for (const u of C.units) for (const s of u.sections) s.blocks.forEach((b, i) => {
  if (b.type !== "exercise" || b.old) return;
  const d = s.blocks[i + 1];
  assert.ok(d?.type === "discussion" && d.for === b.id && d.questions.length >= 3 && d.questions.length <= 4, `${u.id}/${b.id}: нет вопросов для обсуждения`);
  n += 1;
});
console.log("•", n, "упражнений, после каждого есть вопросы");

const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] })
  .catch(() => chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] }));
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
const errors = [];
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(url + ": " + e.message)); p.on("dialog", (d) => d.accept()); await p.goto(BASE + url); return p; };
const step = (s) => console.log("•", s);
const dbOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));
const login = async (p, email, pass) => { await p.fill("#auth-form [name=email]", email); await p.fill("#auth-form [name=password]", pass); await p.click("#auth-submit"); };
const saved = (p) => p.locator("#save-state", { hasText: /^(✓ S|Draft s)aved/ }).waitFor({ timeout: 6000 });

const t = await page("/teacher.html");
await t.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" }, "anna@mail.ru": { uid: "S1", password: "pass123" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" }, "users/S1": { name: "Anna", email: "anna@mail.ru", groupId: "ANNA" }, "users/S2": { name: "Boris", email: "b@mail.ru", groupId: "ANNA" },
    "groups/ANNA": { name: "Anna", openUnits: ["u1", "w1"], releasedUnits: [], openSections: { w1: ["s1e14"] } },
    // до обновления Анна успела сделать одно старое упражнение
    "submissions/u1__S1": { uid: "S1", groupId: "ANNA", unitId: "u1", status: "draft", answers: { gp1: { 1: "my old answer" } } } }));
});
await t.reload(); await login(t, "teacher@uni.ru", "secret1");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForSelector('#unit-nav .sb-uh[data-unit="u1"]');

step("Старое упражнение видно только тому, кто его делал");
const s = await page("/index.html"); await login(s, "anna@mail.ru", "pass123");
await s.waitForSelector("#hero-nav .sb-label");
await s.goto(`${BASE}/index.html#u1/grammar1`); await s.waitForSelector("details.old-ex");
assert.equal(await s.locator("details.old-ex .ex").count(), 1);
assert.equal(await s.locator('details.old-ex [data-ex="gp1"][data-item="1"]').inputValue(), "my old answer");
assert.equal(await s.locator("#content > .ex .ex-n").first().textContent(), "1.5.1");
await s.goto(`${BASE}/index.html#u1/grammar2`); await s.waitForSelector("#ex-gc1b"); assert.equal(await s.locator("details.old-ex").count(), 0);

step("Done: отметка, отмена, сохранение");
await s.goto(`${BASE}/index.html#u1/grammar1`); await s.waitForSelector("#talk-gp1b-talk");
const done = s.locator('[data-done="gp1b-talk"]');
await done.click(); assert.equal(await done.textContent(), "✓ Done"); await saved(s);
const day = (await dbOf(s))["submissions/u1__S1"].answers["gp1b-talk"].done; assert.match(day, /^20\d\d-\d\d-\d\d$/);
await done.click(); await s.waitForTimeout(1500); assert.equal((await dbOf(s))["submissions/u1__S1"].answers["gp1b-talk"].done, "");
await done.click(); await s.waitForTimeout(1500); await s.reload(); await done.waitFor(); assert.equal(await done.getAttribute("aria-pressed"), "true");
assert.equal((await dbOf(s))["submissions/u1__S1"].answers.gp1[1], "my old answer", "старый ответ цел");
await s.locator("#talk-gp1b-talk").screenshot({ path: `${SHOTS}/talk.png` });

step("Автосохранение не перерисовывает страницу: аудио не прерывается");
await s.goto(`${BASE}/index.html#u1/listening`); await s.waitForSelector("audio");
await s.evaluate(() => { document.querySelector("#content audio").dataset.mark = "1"; });
const f = s.locator("#content [data-item]").first();
if ((await f.getAttribute("type")) === "radio") await f.check(); else await f.fill("abc");
await s.evaluate(() => document.activeElement.blur()); await s.waitForTimeout(1800);
assert.equal(await s.locator('audio[data-mark="1"]').count(), 1);
const dur = await s.evaluate(async () => { const out = []; for (const a of document.querySelectorAll("#content audio")) { a.preload = "metadata"; a.load(); await new Promise((r, j) => { a.onloadedmetadata = r; a.onerror = () => j(new Error("audio " + a.src)); }); out.push(Math.round(a.duration)); } return out; }).catch((e) => { assert.fail(e.message); });
console.log("   длительность записей, с:", dur.join(", ")); assert.equal(dur.length, 3);

step("Речь: таймер, запись, текст записи");
await s.goto(`${BASE}/index.html#u1/speaking`); await s.waitForSelector(".spk");
assert.equal(await s.locator(".spk").count(), 3);
const spk = s.locator(".spk").first();
await spk.locator('[data-spk-act="rec"]').click(); await s.waitForSelector(".spk-live:not([hidden])"); await s.waitForTimeout(2500);
await spk.locator('[data-spk-act="rec"]').click(); await spk.locator(".spk-take audio").waitFor({ timeout: 6000 });
await spk.locator('[data-spk-act="tr"]').waitFor();
// распознаватель здесь не запускается: проверяем, что его текст и измерения сохраняются
await s.evaluate(() => {
  const set = (q, v) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
  set('textarea[data-ex="sp3"]', "Both pictures show people at home.");
  set('input[data-ex="_speech"][data-item="sp3"]', JSON.stringify({ total: 60, speech: 40, words: 90, wpm: 135, pauses: 3, longest: 2 }));
});
await s.waitForTimeout(1600);
assert.equal(await spk.locator(".spk-take audio").count(), 1, "запись не исчезла после сохранения");
await s.screenshot({ path: `${SHOTS}/speaking.png`, fullPage: true });
await s.reload(); await s.waitForSelector('[data-sp-line="sp3"]'); assert.match(await s.textContent('[data-sp-line="sp3"]'), /135 words per minute/);

step("Преподаватель: кто отметил, даты для устных заданий, речь");
await t.goto(`${BASE}/teacher.html#u1/grammar1`); await t.waitForSelector('[data-talk="gp1b-talk"]');
assert.match(await t.textContent('[data-talk="gp1b-talk"]'), /Anna: done .*Boris: not done/s);
assert.equal(await t.locator("details.old-ex .ex").count(), U.sections.find((x) => x.id === "grammar1").blocks.filter((b) => b.old).length);
await s.goto(`${BASE}/index.html#u1/grammar1`); await s.locator('[data-done="gp2b-talk"]').click();
await t.waitForFunction(() => /Anna: done/.test(document.querySelector('[data-talk="gp2b-talk"]').textContent), null, { timeout: 6000 });
await t.selectOption("#view-who", "S1"); await t.goto(`${BASE}/teacher.html#u1/speaking`); await t.waitForSelector('[data-sp-line="sp3"]');
assert.match(await t.textContent('[data-sp-line="sp3"]'), /135 words per minute/);
await t.goto(`${BASE}/teacher.html#u1/warmup`); await t.waitForSelector('input[data-date="done"][data-dex="warmup-bank1"]');
await t.click('[data-act="date-page"][data-kind="done"]'); await t.waitForTimeout(300);
assert.ok((await dbOf(t))["groups/ANNA"].dates.u1["warmup-bank1"].done);
await t.goto(`${BASE}/teacher.html#tools/dates`); await t.waitForSelector("text=(discussion)");

step("Статистика");
await t.goto(`${BASE}/teacher.html#tools/stats`); await t.waitForSelector("#talk-stats");
const total = U.sections.flatMap((x) => x.blocks).filter((b) => b.type === "discussion").length;
assert.match(await t.textContent("#talk-stats"), new RegExp(`Anna2 / ${total}`));
await t.check("#inc-drafts"); await t.waitForSelector("#talk-stats"); await t.screenshot({ path: `${SHOTS}/stats.png` });
await t.locator("#talk-stats").screenshot({ path: `${SHOTS}/talk-stats.png` });
await t.goto(`${BASE}/teacher.html#tools/works`); await t.waitForSelector("text=Discussions");
assert.match(await t.locator("table.t tr", { hasText: "Anna" }).first().textContent(), new RegExp(`2 / ${total}`));
await t.click('[data-act="select-student"][data-uid="S1"]'); await t.waitForSelector("#detail .ex");

step("Отметка приносит опыт речи после проверки упражнения");
await t.goto(`${BASE}/teacher.html#u1/grammar1`); await t.click('[data-act="check-ex"][data-ex="gp1b"]');
await t.waitForFunction(() => (JSON.parse(localStorage.getItem("mock:db"))["groups/ANNA"].releasedEx?.u1 || []).includes("gp1b"));

step("Сдача: старые упражнения не считаются, отметки закрыты");
await s.goto(`${BASE}/index.html#u1/grammar1`); await s.waitForSelector("#submit-unit"); await s.click("#submit-unit"); await s.waitForSelector(".ub-sub");
assert.ok(await s.locator('[data-done="gp3b-talk"]').isDisabled());
await t.goto(`${BASE}/teacher.html#tools/access`); await t.click('[data-act="release"][data-unit="u1"]');
await s.waitForSelector(".ub-res");
const r = (await dbOf(s))["results/u1__S1"];
const auto = U.sections.flatMap((x) => x.blocks).filter((b) => b.type === "exercise" && !b.old && b.kind !== "open" && b.graded !== false).reduce((k, b) => k + b.items.length, 0);
assert.equal(r.autoMax, auto); assert.ok(r.auto.gp1); assert.ok(!r.auto.gp2);

step("Ширина телефона");
await s.setViewportSize({ width: 390, height: 844 });
for (const sec of U.sections) { await s.goto(`${BASE}/index.html#u1/${sec.id}`); await s.waitForSelector(".ex"); await s.waitForTimeout(200); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, sec.id); }
await s.screenshot({ path: `${SHOTS}/m.png` });
assert.deepEqual(errors, []);
await browser.close();
console.log("✓ materials.e2e");
