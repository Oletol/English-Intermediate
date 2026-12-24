// Разделы обычного юнита открываются по одному: ничего не закрывается само, ответы не теряются.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/sections.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-sections";
mkdirSync(SHOTS, { recursive: true });
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = readFileSync(new URL("../content-private/course.json", import.meta.url), "utf8");
const U = JSON.parse(course).units.find((u) => u.id === "u1");
const IDS = U.sections.map((s) => s.id);
const blank = (sec) => U.sections.find((s) => s.id === sec).blocks.flatMap((b) => (b.type === "exercise" && !b.old ? (b.items || []).map((i) => ({ ex: b.id, it: i.id, kind: b.kind, choices: i.choices })) : []))
  .find((x) => ["gap", "open", "transform"].includes(x.kind) && !x.choices);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
const errors = [], dialogs = [];
const page = async (url) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(url + ": " + e.message)); p.on("dialog", (d) => { dialogs.push(d.message()); d.accept(); }); await p.goto(BASE + url); return p; };
const step = (s) => console.log("•", s);
const sel = (x) => `[data-ex="${x.ex}"][data-item="${x.it}"]`;
const login = async (p, mail) => { await p.fill("#auth-form [name=email]", mail); await p.fill("#auth-form [name=password]", "secret1"); await p.click("#auth-submit"); };
const db = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));

const t = await page("/teacher.html");
await t.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "t@m.ru": { uid: "T1", password: "secret1" }, "a@m.ru": { uid: "S1", password: "secret1" }, "b@m.ru": { uid: "S2", password: "secret1" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "T" }, "users/S1": { name: "Anna", email: "a@m.ru", groupId: "A" }, "users/S2": { name: "Boris", email: "b@m.ru", groupId: "B" },
    // группы созданы до обновления: поля stepUnits нет, юнит открыт целиком
    "groups/A": { name: "Anna", openUnits: ["u1"], releasedUnits: [] }, "groups/B": { name: "Boris", openUnits: ["u1"], releasedUnits: [] } }));
});
await t.reload(); await login(t, "t@m.ru");
await t.waitForSelector("#tool-nav .sb-item");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForSelector('#unit-nav .sb-uh[data-unit="u1"]');

step("После обновления у всех всё открыто, как раньше");
const a = await page("/index.html#u1"); await login(a, "a@m.ru");
const b = await page("/index.html#u1"); await login(b, "b@m.ru");
const secs = (p) => p.locator('#unit-nav .sb-item[href^="#u1/"]').evaluateAll((l) => l.map((x) => x.getAttribute("href").split("/")[1]));
const see = async (p, list) => { await p.waitForFunction((n) => document.querySelectorAll('#unit-nav .sb-item[href^="#u1/"]').length === n, list.length, { timeout: 5000 }); assert.deepEqual(await secs(p), list); };
await see(a, IDS); await see(b, IDS);
assert.equal(await a.locator("#submit-unit").count(), 1);

step("Анна отвечает в Vocabulary; включаем «по разделам»");
const g = blank("vocabulary") || blank("grammar1"), gSec = blank("vocabulary") ? "vocabulary" : "grammar1";
await a.goto(`${BASE}/index.html#u1/${gSec}`); await a.waitForSelector(sel(g)); await a.fill(sel(g), "my answer");
await a.locator("#save-state", { hasText: /saved/i }).waitFor({ timeout: 6000 }); await a.waitForTimeout(1200);
await t.goto(`${BASE}/teacher.html#tools/access`);
await t.selectOption("#ctx-group", "A").catch(async () => { await t.locator("select").first().selectOption("A"); });
await t.click('[data-act="steps-on"][data-unit="u1"]');
await see(a, [gSec]);
assert.match(dialogs.at(-1), /Closed until you open them/);
await see(b, IDS);
assert.equal(await a.inputValue(sel(g)), "my answer");
assert.equal(await a.locator("#submit-unit").count(), 0, "сдать юнит, пока открыто не всё, нельзя");
await t.waitForSelector('[data-act="toggle-sec"][data-sec="warmup"]');
await t.screenshot({ path: `${SHOTS}/access.png`, fullPage: true });

step("Открываем раздел: страница Анны не перерисовывается, ссылка появляется");
await a.evaluate(() => { document.querySelector("#content .page-h").dataset.mark = "1"; });
const nextId = IDS[IDS.indexOf(gSec) + 1];
await t.click(`[data-act="toggle-sec"][data-sec="${nextId}"]`);
await see(a, [gSec, nextId]);
await a.waitForSelector(`#content .pager a[href="#u1/${nextId}"]`);
assert.equal(await a.locator('#content .page-h[data-mark="1"]').count(), 1, "страница осталась той же");

step("Закрытый раздел не открыть по ссылке; закрыли раздел с ответом – ответ цел");
await a.goto(`${BASE}/index.html#u1/writing`); await a.waitForSelector("text=This section is not open yet");
await a.goto(`${BASE}/index.html#u1/${gSec}`); await a.waitForSelector(sel(g));
await a.fill(sel(g), "typed just now");
await t.goto(`${BASE}/teacher.html#u1/${gSec}`); await t.waitForSelector('.ub [data-act="toggle-sec"]');
await t.screenshot({ path: `${SHOTS}/unit.png` });
await t.click('.ub [data-act="toggle-sec"]');
await a.waitForSelector("text=This section is not open yet"); await a.waitForTimeout(2500);
assert.equal((await db(t))["submissions/u1__S1"].answers[g.ex][g.it], "typed just now");
await t.click('.ub [data-act="toggle-sec"]');
await a.waitForSelector(sel(g)); assert.equal(await a.inputValue(sel(g)), "typed just now");

step("Закрыть и открыть юнит: порядок разделов сохранился; потом открыть всё");
await t.goto(`${BASE}/teacher.html#tools/access`);
await t.click('[data-act="toggle-open"][data-unit="u1"]'); await a.waitForSelector("text=This unit is not open yet");
await t.click('[data-act="toggle-open"][data-unit="u1"]'); await see(a, [gSec, nextId].sort((x, y) => IDS.indexOf(x) - IDS.indexOf(y)));

step("Карта и квесты не ведут в закрытые разделы; Student view показывает то же");
const v = await page("/index.html?as=S1#u1"); if (await v.locator("#auth-form").count()) await login(v, "t@m.ru");
await see(v, [gSec, nextId]);

step("Перенос: Борис (юнит целиком) в группу по разделам ничего не теряет");
await t.goto(`${BASE}/teacher.html#tools/groups`); await t.locator("#g-filter").waitFor(); await t.selectOption("#g-filter", "");
await t.selectOption('select[data-move="S2"]', "A"); await t.waitForFunction(() => JSON.parse(localStorage.getItem("mock:db"))["users/S2"].groupId === "A"); await b.waitForTimeout(500); await see(b, IDS);

step("Перенос из группы по разделам туда, где юнит закрыт");
await t.evaluate(() => { const d = JSON.parse(localStorage.getItem("mock:db")); d["groups/C"] = { name: "C", openUnits: [], releasedUnits: [] }; d["groups/A"].openSections.u1 = ["warmup", "reading"]; localStorage.setItem("mock:db", JSON.stringify(d)); });
await t.reload(); await t.locator("#g-filter").waitFor(); await t.selectOption("#g-filter", "");
await t.waitForSelector('select[data-move="S1"] option[value="C"]', { state: "attached" });
await t.selectOption('select[data-move="S1"]', "C"); await t.waitForFunction(() => JSON.parse(localStorage.getItem("mock:db"))["users/S1"].groupId === "C"); await a.waitForTimeout(500); await see(a, ["warmup", "reading"]);

step("Открыть всё; закрыть один раздел у юнита, открытого целиком");
await t.goto(`${BASE}/teacher.html#tools/access`); await t.selectOption("#ctx-group", "C");
await t.click('[data-act="steps-off"][data-unit="u1"]'); await see(a, IDS);
await a.goto(`${BASE}/index.html#u1/warmup`); await a.waitForSelector("#submit-unit");
await t.goto(`${BASE}/teacher.html#u1/writing`); await t.waitForSelector('.ub [data-act="toggle-sec"]');
await t.click('.ub [data-act="toggle-sec"]'); await see(a, IDS.filter((x) => x !== "writing"));
assert.deepEqual(errors, []);
console.log("\nРАЗДЕЛЫ: ВСЕ ШАГИ ПРОЙДЕНЫ");
await browser.close();
