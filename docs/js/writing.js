// Checking free writing: grammar and spelling (LanguageTool), vocabulary level (CEFR-J A1–B2,
// Octanove C1–C2, Google 10,000 frequency list as a fallback) and use of the unit's vocabulary.
// The check runs in the teacher's browser when the teacher clicks the button; the result is
// saved for each student in exerciseResults and shown under their text.
import { esc } from "./common.js?v=20261105a";

const LT_URL = "https://api.languagetool.org/v2/check";
const LT_LANG = "en-GB";
export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

// ------------------------------------------------------------------ word lists
let VOCAB = null;
export async function loadVocab() {
  if (VOCAB) return VOCAB;
  const r = await fetch("data/vocab-levels.json");
  const d = await r.json();
  VOCAB = { levels: d.levels, phrases: d.phrases, frequent: new Set(d.frequent) };
  return VOCAB;
}

// ------------------------------------------------------------------ lemmas
const IRREGULAR = Object.fromEntries(`be:am,is,are,was,were,been,being|have:has,had,having|do:does,did,done,doing|go:goes,went,gone|
get:got,gotten|make:made|take:took,taken|come:came|see:saw,seen|know:knew,known|give:gave,given|find:found|think:thought|
tell:told|become:became|leave:left|feel:felt|bring:brought|begin:began,begun|keep:kept|hold:held|write:wrote,written|
stand:stood|hear:heard|let:let|mean:meant|set:set|meet:met|run:ran|pay:paid|sit:sat|speak:spoke,spoken|lie:lay,lain|
lead:led|read:read|grow:grew,grown|lose:lost|fall:fell,fallen|send:sent|build:built|understand:understood|draw:drew,drawn|
break:broke,broken|spend:spent|cut:cut|rise:rose,risen|drive:drove,driven|buy:bought|wear:wore,worn|choose:chose,chosen|
seek:sought|throw:threw,thrown|catch:caught|deal:dealt|win:won|forget:forgot,forgotten|teach:taught|sell:sold|fight:fought|
eat:ate,eaten|sleep:slept|fly:flew,flown|drink:drank,drunk|sing:sang,sung|swim:swam,swum|forgive:forgave,forgiven|
hide:hid,hidden|shake:shook,shaken|steal:stole,stolen|wake:woke,woken|ring:rang,rung|feed:fed|hang:hung|shoot:shot|
light:lit|bite:bit,bitten|stick:stuck|lend:lent|bend:bent|swear:swore,sworn|tear:tore,torn|freeze:froze,frozen|
person:people|child:children|man:men|woman:women|foot:feet|tooth:teeth|mouse:mice|good:better,best|bad:worse,worst|
far:further,farther,furthest,farthest|i:me,my,mine|we:us,our,ours|he:him,his|she:her,hers|they:them,their,theirs`
  .replace(/\s/g, "").split("|").flatMap((g) => { const [base, forms] = g.split(":"); return forms.split(",").map((f) => [f, base]); }));

function candidates(w) {
  const c = [w];
  if (IRREGULAR[w]) c.push(IRREGULAR[w]);
  const add = (x) => x.length > 1 && c.push(x);
  if (w.endsWith("ies")) add(w.slice(0, -3) + "y");
  if (w.endsWith("es")) add(w.slice(0, -2));
  if (w.endsWith("s") && !w.endsWith("ss")) add(w.slice(0, -1));
  if (w.endsWith("ied")) add(w.slice(0, -3) + "y");
  if (w.endsWith("ed")) { add(w.slice(0, -2)); add(w.slice(0, -1)); if (/(.)\1ed$/.test(w)) add(w.slice(0, -3)); }
  if (w.endsWith("ing")) { add(w.slice(0, -3)); add(w.slice(0, -3) + "e"); if (/(.)\1ing$/.test(w)) add(w.slice(0, -4)); if (w.endsWith("ying")) add(w.slice(0, -4) + "ie"); }
  if (w.endsWith("er")) { add(w.slice(0, -2)); add(w.slice(0, -1)); if (w.endsWith("ier")) add(w.slice(0, -3) + "y"); }
  if (w.endsWith("est")) { add(w.slice(0, -3)); add(w.slice(0, -2)); if (w.endsWith("iest")) add(w.slice(0, -4) + "y"); }
  if (w.endsWith("'s")) add(w.slice(0, -2));
  return c;
}
export function lemma(w, levels) {
  const c = candidates(w);
  return c.find((x) => levels?.[x]) || (IRREGULAR[w] || c[c.length > 1 ? 1 : 0]);
}

export function tokens(text) {
  return (String(text || "").toLowerCase().replace(/[’‘]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) || [])
    .filter((t) => !/^'/.test(t));
}

// ------------------------------------------------------------------ vocabulary profile
const NOT_WORDS = new Set(["s", "t", "ll", "re", "ve", "d", "m"]);
export function vocabProfile(text, V, unitPhrases = []) {
  const toks = tokens(text).map((t) => t.replace(/'(s|t|ll|re|ve|d|m)$/, "")).filter((t) => t && !NOT_WORDS.has(t));
  const counts = Object.fromEntries(LEVELS.map((l) => [l, 0]));
  const high = new Map(), off = new Set();
  const lemmas = toks.map((t) => {
    const lm = lemma(t, V.levels);
    const lv = V.levels[lm];
    if (lv) { counts[lv]++; if (lv >= "B2") high.set(lm, lv); }
    else if (!V.frequent.has(t) && !V.frequent.has(lm) && t.length > 2) off.add(t);
    return lm;
  });
  return {
    words: toks.length,
    counts,
    high: [...high].map(([w, l]) => ({ w, l })).sort((a, b) => b.l.localeCompare(a.l) || a.w.localeCompare(b.w)),
    offList: [...off].slice(0, 30),
    unitUsed: unitPhrases.filter((p) => phraseUsed(p, toks)),
  };
}

// Multi-word unit vocabulary: "have something in common" matches "have a lot in common",
// "mute a chat" matches "muted the noisy group chat", "lose touch" matches "lost touch".
const WILD = new Set(["something", "somebody", "someone", "sb", "sth", "one's"]);
const DET = new Set(["a", "an", "the", "my", "your", "his", "her", "its", "our", "their", "this", "that", "these", "those", "some", "any"]);
export function phraseUsed(phrase, toks) {
  const p = tokens(phrase).map((t) => (WILD.has(t) ? "*" : DET.has(t) ? "?" : new Set(candidates(t))));
  const sets = toks.map((t) => new Set(candidates(t)));
  const same = (a, b) => [...a].some((x) => b.has(x));
  const match = (i, j) => {
    if (j === p.length) return true;
    if (i >= toks.length) return p.slice(j).every((x) => x === "?");
    const pj = p[j];
    if (pj === "*") { for (let k = 1; k <= 4 && i + k <= toks.length; k++) if (match(i + k, j + 1)) return true; return false; }
    if (pj === "?") { for (let k = 0; k <= 3 && i + k <= toks.length; k++) if (match(i + k, j + 1)) return true; return false; }
    return same(pj, sets[i]) && match(i + 1, j + 1);
  };
  for (let i = 0; i < toks.length; i++) if (match(i, 0)) return true;
  return false;
}

// The unit's vocabulary database: flashcard fronts + any "vocab" lists in exercises
export function unitVocabulary(content) {
  const out = new Set();
  for (const s of content?.sections || [])
    for (const b of s.blocks || []) {
      // verb forms in brackets ("lie low (lay, lain)") are not part of the phrase
      if (b.type === "flashcards") (b.cards || []).forEach((c) => out.add(String(c.front).replace(/\s*\([^)]*\)\s*$/, "")));
      if (Array.isArray(b.vocab)) b.vocab.forEach((v) => out.add(v));
    }
  return [...out];
}

// ------------------------------------------------------------------ the unit's grammar in free writing
// Each unit lists the structures it teaches ("grammar": ["present-perfect", …] on any block).
// The check finds them in the student's text with simple patterns and shows one example of each,
// so the teacher can see at a glance which structures the student actually used.
const ING_NOT_VERB = new Set(("interesting boring amazing exciting exhausting charming annoying amusing shocking surprising " +
  "tiring relaxing outgoing caring loving striking willing thing nothing something everything anything king ring morning " +
  "evening ceiling building wedding clothing meeting feeling good-looking easy-going hard-working eye-catching").split(" "));
const NOT_PARTICIPLE = new Set("red bed need seed speed shed tired bored interested excited worried wicked naked crooked hooked wrinkled freckled curled".split(" "));
const PART = "been|done|gone|seen|known|given|taken|made|had|found|thought|told|become|left|felt|brought|begun|kept|held|written|" +
  "stood|heard|meant|met|paid|sat|spoken|led|read|grown|lost|fallen|sent|built|understood|drawn|broken|spent|risen|driven|bought|" +
  "worn|chosen|caught|won|forgotten|taught|sold|fought|eaten|slept|flown|drunk|sung|swum|hidden|shaken|stolen|woken|fed|hung|shot|" +
  "put|come|said|run|cut|let|set|learnt|spelt|burnt|dreamt|smelt|lent|bent|dealt|sought|thrown|hurt|cost|shut|lit|spoilt|swept|wept";
const BE = "(?:am|is|are|'m|'s|'re|isn't|aren't)";
const HAVE = "(?:have|has|'ve|haven't|hasn't)";
const SUBJ = "(?:\\s+(?:i|you|we|they|he|she|it))?";
const ADV = "(?:\\s+(?:not|never|just|already|ever|always|still|recently|only|really|also|finally))*";
export const GRAMMAR = {
  "present-continuous": { label: "present continuous", re: new RegExp(`\\b${BE}${SUBJ}${ADV}\\s+([a-z-]+ing)\\b`, "gi"), skip: (m) => ING_NOT_VERB.has(m[1].toLowerCase()) },
  "present-perfect": { label: "present perfect", re: new RegExp(`\\b${HAVE}${SUBJ}${ADV}\\s+(?!been\\s+[a-z]+ing\\b)([a-z]+ed|${PART})\\b`, "gi"), skip: (m) => NOT_PARTICIPLE.has(m[1].toLowerCase()) },
  "present-perfect-continuous": { label: "present perfect continuous", re: new RegExp(`\\b(?:${HAVE}|'s)${SUBJ}${ADV}\\s+been\\s+[a-z]+ing\\b`, "gi") },
  "comparative": { label: "comparative + than", re: /\b(?:more|less|better|worse|[a-z]+er)\s+(?:[a-z]+\s+)?than\b/gi, skip: (m) => /^(?:rather|other)\b/i.test(m[0]) },
  "superlative": { label: "superlative", re: /\bthe\s+(?:(?:second|third)\s+)?(?:most|least|best|worst|[a-z]{2,}est)\b/gi,
    skip: (m) => /\b(?:rest|west|east|interest|forest|test|guest|chest|nest|request|contest|protest|honest|modest)$/i.test(m[0]) },
  "as-as": { label: "as … as", re: /\bas\s+(?!well\b|soon\b|long\b|far\b|if\b|though\b|a\b)[a-z]+(?:\s+[a-z]+)?\s+as\b/gi },
  "the-the": { label: "the …er, the …er", re: /\bthe\s+(?:more|less|better|worse|[a-z]+er)\b[^.!?;]{0,60}?,\s*the\s+(?:more|less|better|worse|[a-z]+er)\b/gi },
  "exclamation": { label: "exclamation with What / How", re: /(?:^|[.!?]\s+|["“]\s*)((?:what|how)\b[^.!?\n]{1,60}!)/gi },
};
export function grammarUsed(text, ids = []) {
  const t = String(text || "").replace(/[’‘]/g, "'");
  const out = [];
  for (const id of ids) {
    const g = GRAMMAR[id];
    if (!g) continue;
    g.re.lastIndex = 0;
    let m, eg = "";
    while ((m = g.re.exec(t))) { if (!g.skip || !g.skip(m)) { eg = (m[1] && id === "exclamation" ? m[1] : m[0]).trim(); break; } }
    if (eg) out.push({ id, label: g.label, eg: eg.length > 60 ? eg.slice(0, 57) + "…" : eg });
  }
  return out;
}
// all structures listed anywhere in the unit (or the episode)
export function unitGrammar(content) {
  const out = new Set();
  for (const s of content?.sections || []) for (const b of s.blocks || []) if (Array.isArray(b.grammar)) b.grammar.forEach((g) => GRAMMAR[g] && out.add(g));
  return [...out];
}

// ------------------------------------------------------------------ grammar (LanguageTool)
// One request per student: all items of the exercise are sent together and split back.
export async function grammarCheck(texts) {
  const SEP = "\n\n";
  const parts = Object.entries(texts).filter(([, t]) => String(t || "").trim());
  if (!parts.length) return {};
  let full = "", spans = [];
  for (const [id, t] of parts) { spans.push({ id, start: full.length, end: full.length + t.length }); full += t + SEP; }
  const body = new URLSearchParams({ text: full, language: LT_LANG, enabledOnly: "false" });
  const r = await fetch(LT_URL, { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  if (!r.ok) throw new Error(`LanguageTool answered ${r.status}`);
  const data = await r.json();
  const out = Object.fromEntries(parts.map(([id]) => [id, []]));
  for (const m of data.matches || []) {
    const sp = spans.find((s) => m.offset >= s.start && m.offset < s.end);
    if (!sp) continue;
    out[sp.id].push({
      offset: m.offset - sp.start, length: m.length,
      message: m.message, short: m.shortMessage || "",
      fix: (m.replacements || []).slice(0, 3).map((x) => x.value),
      type: m.rule?.issueType || "", category: m.rule?.category?.name || "",
    });
  }
  return out;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ feedback shown under the text
export function wordCount(text) { return tokens(text).length; }

export function feedbackHTML(fb, { checkedAt } = {}) {
  if (!fb) return "";
  const text = String(fb.text || "");
  // highlighted text
  let html = "", pos = 0;
  for (const is of [...(fb.issues || [])].sort((a, b) => a.offset - b.offset)) {
    if (is.offset < pos) continue;
    html += esc(text.slice(pos, is.offset));
    html += `<mark class="lt ${is.type === "misspelling" ? "sp" : ""}" title="${esc(is.message)}">${esc(text.substr(is.offset, is.length))}</mark>`;
    pos = is.offset + is.length;
  }
  html += esc(text.slice(pos));
  const issues = (fb.issues || []).map((is) => `<li><b>${esc(text.substr(is.offset, is.length))}</b> – ${esc(is.message)}${is.fix?.length ? ` <span class="fix">Try: ${is.fix.map((f) => `“${esc(f)}”`).join(", ")}</span>` : ""}</li>`).join("");
  const v = fb.vocab;
  const total = v ? LEVELS.reduce((n, l) => n + v.counts[l], 0) || 1 : 1;
  const bars = v ? LEVELS.map((l) => `<span class="lvchip lv-${l}" title="${l}: ${v.counts[l]} words">${l} <b>${Math.round((100 * v.counts[l]) / total)}%</b></span>`).join("") : "";
  return `<div class="wfb">
    <div class="wfb-h">Feedback on your text${checkedAt ? ` <span class="muted">· checked ${esc(checkedAt)}</span>` : ""}</div>
    ${fb.grammarError ? `<p class="muted">The grammar check was not available this time.</p>` : ""}
    <div class="wfb-text">${html}</div>
    ${issues ? `<ul class="wfb-issues">${issues}</ul>` : fb.grammarError ? "" : `<p class="wfb-ok">No grammar or spelling problems were found.</p>`}
    ${v ? `<div class="wfb-v"><span class="muted">${v.words} words</span> ${bars}</div>
      ${v.high.length ? `<p class="wfb-line"><b>Words at B2 and above:</b> ${v.high.map((x) => `${esc(x.w)} <small>${x.l}</small>`).join(", ")}</p>` : ""}
      ${fb.unitTotal ? `<p class="wfb-line"><b>${fb.scope === "episode" ? "Phrases from this episode used" : "Unit phrases used"} (${v.unitUsed.length} of ${fb.unitTotal}):</b> ${v.unitUsed.length ? v.unitUsed.map(esc).join(", ") : "none yet"}</p>` : ""}
      ${fb.grammarTotal ? `<p class="wfb-line"><b>Unit grammar used (${(fb.grammar || []).length} of ${fb.grammarTotal}):</b> ${(fb.grammar || []).length ? fb.grammar.map((g) => `${esc(g.label)} <i>(${esc(g.eg)})</i>`).join(", ") : "none yet"}${fb.grammarMissing?.length ? ` <span class="muted">· not used: ${fb.grammarMissing.map(esc).join(", ")}</span>` : ""}</p>` : ""}
      ${v.offList.length ? `<p class="wfb-line muted">Not in the word lists (names, rare words or misspellings): ${v.offList.map(esc).join(", ")}</p>` : ""}` : ""}
    <p class="wfb-src">Grammar suggestions by <a href="https://languagetool.org" target="_blank">LanguageTool</a> · vocabulary levels from the CEFR-J Wordlist and the Octanove Vocabulary Profile</p>
  </div>`;
}
