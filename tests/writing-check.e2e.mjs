// Проверка письма: каждое письменное задание курса (LanguageTool и ИИ, оба с подставными ответами), страница Writing check,
// ключ ИИ не попадает в базу, преподаватель видит под текстом студента тот же разбор, что и студент.
// Запуск: python3 -m http.server 5055 -d docs &  node tests/writing-check.e2e.mjs
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const BASE = "http://127.0.0.1:5055", SHOTS = "/tmp/shots-writing", KEY = "test-key-not-real";
mkdirSync(SHOTS, { recursive: true });
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = readFileSync(new URL("../content-private/course.json", import.meta.url), "utf8");
const TASKS = JSON.parse(course).units.flatMap((u) => u.sections.flatMap((s) => (s.blocks || []).filter((b) => b.kind === "open" && !b.old)
  .map((ex) => ({ unit: u.id, sec: s.id, ex }))));
const TEXT = "Last year my friends and I have visited a small town. We discuss about it every day, because the town is more crowded than before.";
const step = (s) => console.log("•", s);
const errors = [], lt = [], ai = [];
let aiDown = false;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
await ctx.route("https://api.languagetool.org/**", (r) => {
  const text = new URLSearchParams(r.request().postData()).get("text"); lt.push(text);
  const matches = [];
  for (let i = text.indexOf("discuss about"); i >= 0; i = text.indexOf("discuss about", i + 1))
    matches.push({ offset: i, length: 13, message: "No preposition after discuss.", replacements: [{ value: "discuss" }], rule: { issueType: "grammar", category: { name: "Grammar" } } });
  matches.push({ offset: 0, length: 4, message: "A comma is missing.", replacements: [], rule: { issueType: "typographical", category: { name: "Punctuation" } } });
  r.fulfill({ contentType: "application/json", headers: cors, body: JSON.stringify({ matches }) });
});
await ctx.route("https://api.groq.com/**", (r) => {
  if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
  if (aiDown) return r.fulfill({ status: 401, headers: cors, body: '{"error":"bad key"}' });
  const body = JSON.parse(r.request().postData()), user = body.messages.at(-1).content;
  ai.push({ auth: r.request().headers().authorization, body, user });
  const m = /one text per item\):\n(\{.*\})/.exec(user);
  const items = Object.fromEntries(Object.keys(m ? JSON.parse(m[1]) : {}).map((id) => [id, {
    errors: [{ quote: "have visited", fix: "visited", explain: "Use the past simple with last year.", type: "grammar" }, { quote: "not in the text", fix: "x", explain: "invented", type: "grammar" }],
    target: [{ quote: "have visited", structure: "present-perfect", ok: false, fix: "visited" }, { quote: "more crowded than", structure: "comparative", ok: true }],
    comment: "A clear story.", level: "B1" }]));
  r.fulfill({ contentType: "application/json", headers: cors, body: JSON.stringify({ choices: [{ message: { content: m ? JSON.stringify({ items }) : '{"ok": true}' } }] }) });
});
const t = await ctx.newPage(); t.setDefaultTimeout(8000);
t.on("pageerror", (e) => errors.push(e.message));
const dialogs = []; t.on("dialog", (d) => { dialogs.push(d.message()); d.accept(); });
const mdb = () => t.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));

await t.goto(BASE + "/teacher.html");
await t.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" }, "s@uni.ru": { uid: "S1", password: "secret1" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" } }));
});
await t.reload();
await t.fill("#auth-form [name=email]", "teacher@uni.ru"); await t.fill("#auth-form [name=password]", "secret1"); await t.click("#auth-submit");
await t.waitForSelector("#tool-nav .sb-item");
await t.click('a[href="#tools/content"]'); await t.waitForSelector("#import-text");
await t.evaluate((c) => { document.querySelector("#import-text").value = c; }, course);
await t.click("[data-act=import]"); await t.waitForSelector("#import-status:has-text('Imported')");
await t.waitForTimeout(600); await t.click('a[href="#tools/groups"]'); await t.fill("#g-name", "Anna"); await t.fill("#g-code", "anna"); await t.click("[data-act=create-group]");
await t.waitForSelector("code:text('ANNA')");
await t.evaluate(({ tasks, text }) => {
  const db = JSON.parse(localStorage.getItem("mock:db"));
  const gid = Object.keys(db).find((k) => k.startsWith("groups/")).split("/")[1];
  const g = db["groups/" + gid]; g.openUnits = [...new Set(tasks.map((x) => x.unit))]; g.openSections = {};
  for (const x of tasks) (g.openSections[x.unit] ??= []).push(x.sec);
  db["users/S1"] = { name: "Anna", email: "s@uni.ru", groupId: gid };
  for (const x of tasks) {
    const s = (db[`submissions/${x.unit}__S1`] ??= { uid: "S1", groupId: gid, unitId: x.unit, status: "draft", updatedAt: { __ts: Date.now() }, answers: {} });
    s.answers[x.id] = Object.fromEntries(x.items.map((i) => [i, text]));
  }
  localStorage.setItem("mock:db", JSON.stringify(db));
}, { tasks: TASKS.map((x) => ({ unit: x.unit, sec: x.sec, id: x.ex.id, items: x.ex.items.map((i) => i.id) })), text: TEXT });
await t.reload(); await t.waitForSelector("#tool-nav .sb-item");

async function check({ unit, sec, ex }) {
  await t.evaluate((h) => { location.hash = h; }, `#${unit}/${sec}`);
  const btn = `[data-act="check-writing"][data-ex="${ex.id}"]`;
  await t.waitForSelector(btn);
  const before = (await mdb())[`exerciseResults/${unit}__S1`]?.feedbackAt?.[ex.id];
  await t.waitForTimeout(5);
  await t.click(btn);
  await t.waitForFunction(([k, id, b]) => { const a = JSON.parse(localStorage.getItem("mock:db"))[k]?.feedbackAt?.[id]; return a && JSON.stringify(a) !== b; },
    [`exerciseResults/${unit}__S1`, ex.id, JSON.stringify(before)]);
  await t.waitForSelector(`[data-act="hide-writing"][data-ex="${ex.id}"]`);
  await t.waitForSelector(`#ex-${ex.id} .wfb`);
  return (await mdb())[`exerciseResults/${unit}__S1`].feedback[ex.id];
}

step(`LanguageTool: ${TASKS.length} письменных заданий`);
for (const x of TASKS) {
  const fb = await check(x), id = x.unit + "/" + x.ex.id;
  assert.equal(Object.keys(fb).length, x.ex.items.length, id + ": every item is checked");
  for (const f of Object.values(fb)) {
    assert.ok(f.issues.some((i) => TEXT.substr(i.offset, i.length) === "discuss about"), id + ": the mistake is at its place");
    assert.ok(f.vocab.words > 10 && f.unitTotal > 0 && /^[ABC][12]$/.test(f.level), id + ": vocabulary, phrases, level");
    if (x.ex.transcript) assert.ok(!f.issues.some((i) => i.type === "typographical"), id + ": no punctuation remarks in a transcript");
  }
  assert.equal(await t.locator(`#ex-${x.ex.id} .wfb`).count(), x.ex.items.length, id + ": the teacher sees the feedback in the unit");
}
assert.equal(lt.length, TASKS.length); assert.equal(ai.length, 0, "nothing goes to AI until it is switched on");
const fbDb = await mdb();
assert.equal(fbDb["exerciseResults/u1__S1"].feedback.vc13b[1].scope, "section");
assert.equal(fbDb["exerciseResults/u1__S1"].feedback.rd9[1].scope, "task");
assert.equal(fbDb["exerciseResults/u1__S1"].feedback.wr7[1].scope, "unit");

step("Writing check: ключ ИИ");
await t.click('a[href="#tools/checker"]');
await t.check('input[name="ai-on"][value="1"]');
assert.match(await t.textContent("#ai-status"), /no key yet/);
await t.fill("#ai-key", KEY); await t.click("[data-act=ai-test]");
await t.waitForSelector("#ai-status:has-text('The key works')");
assert.equal(ai.at(-1).auth, "Bearer " + KEY);
await t.fill("#try-text", TEXT); await t.click("[data-act=try-check]"); await t.waitForSelector("#try-out .wfb-comment");
await t.screenshot({ path: SHOTS + "/checker.png", fullPage: true });
await t.selectOption("#ai-provider", "mistral"); await t.waitForSelector("#ai-key[value='']");
await t.selectOption("#ai-provider", "groq"); assert.equal(await t.inputValue("#ai-key"), KEY, "each service keeps its own key");

step("ИИ: все письменные задания");
const ltBefore = lt.length;
for (const x of TASKS) {
  const fb = await check(x), id = x.unit + "/" + x.ex.id;
  for (const f of Object.values(fb)) {
    assert.equal(f.engine, "ai", id); assert.equal(f.comment, "A clear story.", id);
    assert.deepEqual(f.issues.map((i) => TEXT.substr(i.offset, i.length)), ["have visited"], id + ": an invented quote is dropped");
    assert.deepEqual(f.vocab, fbDb[`exerciseResults/${x.unit}__S1`].feedback[x.ex.id][Object.keys(fb)[0]].vocab, id);
  }
  assert.equal(ai.at(-1).user.includes("THE ANSWERS ARE SPOKEN"), !!x.ex.transcript, id);
  assert.ok(!ai.at(-1).user.includes("Anna") && !ai.at(-1).user.includes("s@uni.ru"), "no names or addresses");
}
assert.equal(lt.length, ltBefore, "LanguageTool is not used while AI works");
assert.match(dialogs.at(-1), /sent to Groq/);
assert.ok(!(await t.evaluate(() => localStorage.getItem("mock:db"))).includes(KEY), "the key never goes into the database");

step("Что видит студент");
const s = await (await browser.newContext()).newPage();
await s.context().route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
await s.goto(BASE + "/index.html");
await s.evaluate((d) => { for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }, await t.evaluate(() => ({ "mock:db": localStorage.getItem("mock:db"), "mock:auth": localStorage.getItem("mock:auth") })));
await s.reload();
await s.fill("#auth-form [name=email]", "s@uni.ru"); await s.fill("#auth-form [name=password]", "secret1"); await s.click("#auth-submit");
await s.waitForSelector("#app:not([hidden])");
await s.goto(BASE + "/index.html#u1/grammar2");
await s.waitForSelector("#ex-gc10b .wfb-comment");
const seen = await s.textContent("#ex-gc10b .wfb");
assert.match(seen, /present perfect|comparative/); assert.ok(!/only you see it/.test(seen), "the level estimate is for the teacher");
assert.match(seen, /have visited/); assert.match(seen, /written by AI \(Groq\)/);
for (const w of [1280, 390]) { await s.setViewportSize({ width: w, height: 844 }); await s.locator("#ex-gc10b .wfb").screenshot({ path: `${SHOTS}/student-${w}.png` });
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); }

step("ИИ не отвечает: работает LanguageTool");
aiDown = true;
const wr7 = TASKS.find((x) => x.ex.id === "wr7");
const fb = await check(wr7);
assert.equal(fb[1].engine, "languagetool"); assert.equal(fb[1].comment, ""); assert.equal(fb[1].target.length, 0);
await t.waitForSelector(".toast:has-text('AI did not answer')");
await t.click(`[data-act="hide-writing"][data-ex="wr7"]`);
await t.waitForSelector("#ex-wr7 .wfb", { state: "detached" });

step("Телефон: страница Writing check");
await t.setViewportSize({ width: 390, height: 844 });
await t.goto(BASE + "/teacher.html#tools/checker"); await t.waitForSelector("#ai-key");
await t.screenshot({ path: SHOTS + "/checker-390.png" });
assert.deepEqual(await t.evaluate(() => (document.documentElement.scrollWidth > innerWidth ? [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".toast")).map((e) => e.outerHTML.slice(0, 80)) : [])), []);
await t.click("[data-act=ai-forget]"); await t.waitForSelector("#ai-key", { state: "detached" });
assert.ok(!(await t.evaluate(() => JSON.stringify(localStorage))).includes(KEY), "Delete the key");
assert.deepEqual(errors, []);
console.log("\nWRITING CHECK: ВСЕ ШАГИ ПРОЙДЕНЫ");
await browser.close();
