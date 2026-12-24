// The game: names, talents, items and rewards. To rename something, change the text here only;
// the keys (vocab, phrases, "head:0" …) are stored in the database and must stay as they are.

// Raise this number after changing the rules in classify() (game.js): the teacher page then
// rebuilds the exercise index of every unit by itself.
export const INDEX_V = 3;

// 15 portraits on each sheet, from left to right and from top to bottom; PORTRAIT_LEVELS below says when they open
const FOREST = ["Wanderer", "Herbalist", "Keeper", "Messenger", "Pathfinder", "Alchemist", "Enchanter", "Stargazer",
  "Cartographer", "Navigator", "Knight", "Dragon tamer", "Frost mage", "Forest guardian", "Sovereign"];
const ACADEMY = ["First-year", "Library night", "Lecture", "Café notes", "Pen friend", "Debate", "Drama club", "Exchange year",
  "Field research", "Deadline", "Exam day", "Conference speaker", "Thesis defence", "Graduation", "Head of the Academy"];

// A new hero also needs a line in firestore.rules (validHero) and in FIT (hero-view.js)
export const HEROES = {
  "elf-f": { title: "Elven Scholar", img: "hero-f", portraits: "portraits-f", names: FOREST, about: "Reads the old scrolls and never leaves a word unlearned." },
  "elf-m": { title: "Elven Ranger", img: "hero-m", portraits: "portraits-m", names: FOREST, about: "Follows every trail in the text and always finds the way back." },
  "mage-f": { title: "Mage Lexicographer", img: "hero-mage-f", portraits: "portraits-mage-f", names: ACADEMY, about: "Knows where every word was born and which spell it still carries." },
  "mage-m": { title: "Mage Rune Professor", img: "hero-mage-m", portraits: "portraits-mage-m", names: ACADEMY, about: "Reads a sentence like a star map and finds the rule behind it." },
  "dragonkin-f": { title: "Dragonkin Debater", img: "hero-dragonkin-f", portraits: "portraits-dragonkin-f", names: ACADEMY, about: "Has an answer for everything, and most of the answers are good." },
  "dragonkin-m": { title: "Dragonkin Chronicler", img: "hero-dragonkin-m", portraits: "portraits-dragonkin-m", names: ACADEMY, about: "Writes down every story, so that nothing is lost or forgotten." },
  "foxfolk-f": { title: "Foxfolk Field Linguist", img: "hero-foxfolk-f", portraits: "portraits-foxfolk-f", names: ACADEMY, about: "Collects living words on the road and never travels without a notebook." },
  "foxfolk-m": { title: "Foxfolk Interpreter", img: "hero-foxfolk-m", portraits: "portraits-foxfolk-m", names: ACADEMY, about: "Slips from one language into another and is at home in both." },
};

// ------------------------------------------------------------------ talents
// Six schools. The first talent opens the fork: two specialisations.
// A rank opens in one of two ways: the hero reaches the level (TALENT_LEVELS), or the student
// completes the number of tasks (goals, for ranks 1, 2 and 3). It also costs a talent point.
// A closed exercise counts as completed when at least PASS of its answers are correct.
// xp / gold: which activity gets a bonus (rate per rank).
export const TALENT_LEVELS = { root: [3, 11, 20], fork: [6, 15, 24] };
export const PASS = .6;
// icon: the place in talents.webp, 3 in a row; one row for each school
export const SCHOOLS = [
  { id: "vocab", name: "Word Hoard", skill: "Vocabulary", icon: 0, color: "#75c6ff", nodes: [
    { key: "vocab", name: "Word Hoard", icon: 0, what: "Completed vocabulary exercises", metric: "ex:vocab", goals: [20, 110, 240], xp: "vocab", rate: .05 },
    { key: "phrases", name: "Phrase Hunter", icon: 1, what: "Completed exercises with phrases and phrasal verbs", metric: "ex:vocab.phrases", goals: [10, 35, 75], xp: "vocab.phrases", rate: .1 },
    { key: "forms", name: "Wordsmith", icon: 2, what: "Completed exercises on word formation, synonyms and opposites", metric: "ex:vocab.forms", goals: [10, 30, 65], gold: "vocab", rate: .1 }] },
  { id: "grammar", name: "Rune Craft", skill: "Grammar", icon: 3, color: "#ffb86b", nodes: [
    { key: "grammar", name: "Rune Craft", icon: 3, what: "Completed grammar exercises", metric: "ex:grammar", goals: [14, 60, 130], xp: "grammar", rate: .05 },
    { key: "tenses", name: "Time Weaver", icon: 4, what: "Completed exercises on tenses", metric: "ex:grammar.tenses", goals: [9, 32, 68], xp: "grammar.tenses", rate: .1 },
    { key: "patterns", name: "Pattern Keeper", icon: 5, what: "Completed exercises on other structures", metric: "ex:grammar.patterns", goals: [9, 32, 68], gold: "grammar", rate: .1 }] },
  { id: "reading", name: "Between the Lines", skill: "Reading and stories", icon: 6, color: "#7fe0c3", nodes: [
    { key: "reading", name: "Between the Lines", icon: 6, what: "Completed exercises on texts, recordings and stories", metric: "ex:reading", goals: [10, 45, 95], xp: "reading", rate: .05 },
    { key: "detail", name: "Truth Seeker", icon: 7, what: "Completed exercises on texts", metric: "ex:reading.detail", goals: [8, 28, 56], xp: "reading.detail", rate: .1 },
    { key: "story", name: "Story Tracker", icon: 8, what: "Completed exercises on films, episodes and recordings", metric: "ex:reading.story", goals: [6, 20, 42], gold: "reading", rate: .1 }] },
  { id: "writing", name: "Golden Quill", skill: "Writing", icon: 9, color: "#de92ff", nodes: [
    { key: "writing", name: "Golden Quill", icon: 9, what: "Texts checked by your teacher", metric: "texts", goals: [4, 25, 55], xp: "writing", rate: .05 },
    { key: "bard", name: "Bard", icon: 10, what: "Words in your checked texts", metric: "words", goals: [1200, 4000, 8000], gold: "writing", rate: .15 },
    { key: "polish", name: "Master Editor", icon: 11, what: "Texts improved after feedback", metric: "revisions", goals: [4, 10, 20], xp: "writing", rate: .1 }] },
  { id: "flame", name: "Steady Flame", skill: "Consistency", icon: 12, color: "#ffd383", nodes: [
    { key: "flame", name: "Steady Flame", icon: 12, what: "Days when you worked on the course", metric: "days", goals: [10, 60, 130], xp: "flame", rate: .05 },
    { key: "weeks", name: "Unbroken Path", icon: 13, what: "Weeks in a row with at least one day of work", metric: "bestWeeks", goals: [6, 18, 36], gold: "flame", rate: .15 },
    { key: "chapters", name: "Last Page", icon: 14, what: "Completed chapters", metric: "chapters", goals: [5, 20, 42], xp: "chapter", rate: .1 }] },
  { id: "speech", name: "Silver Tongue", skill: "Speaking", icon: 15, color: "#ff9db4", nodes: [
    { key: "speech", name: "Silver Tongue", icon: 15, what: "Finished discussions and speaking tasks", metric: "talks", goals: [60, 300, 650], xp: "speech", rate: .05 },
    { key: "fluency", name: "Free River", icon: 16, what: "Points for fluency from your teacher", metric: "speech:fluency", goals: [14, 30, 65], xp: "speech.fluency", rate: .1 },
    { key: "accuracy", name: "Clear Voice", icon: 17, what: "Points for accuracy and pronunciation from your teacher", metric: "speech:accuracy", goals: [14, 30, 65], gold: "speech", rate: .15 }] },
];
export const TALENTS = SCHOOLS.flatMap((s) => s.nodes.map((n, i) => ({ ...n, school: s.id, parent: i ? s.nodes[0].key : null, levels: TALENT_LEVELS[i ? "fork" : "root"] })));
export const RANKS = 3;
export const ROMAN = ["", "I", "II", "III"];
// what is counted for a talent: one, many (for "4 more exercises to Rune Craft II")
export const METRIC_WORDS = { ex: ["exercise", "exercises"], texts: ["text", "texts"], words: ["word", "words"], revisions: ["improved text", "improved texts"],
  days: ["day", "days"], bestWeeks: ["week in a row", "weeks in a row"], chapters: ["chapter", "chapters"], talks: ["discussion", "discussions"], speech: ["speaking point", "speaking points"] };
export const POINTS_PER_LEVEL = 1;
export const POINTS_PER_GUARDIAN = 1;   // for each unit whose test is won

// ------------------------------------------------------------------ experience
export const XP = {
  answer: 1,        // an answer in a checked exercise
  correct: 2,       // … and it is correct
  openItem: 4,      // a sentence or a short answer checked by the teacher
  text: 40,         // a text of the required length (a shorter one gets a part of it)
  revision: 15,     // the text was improved after feedback and checked again
  chapter: 30,      // CHAPTER_PART of the exercises of a section are checked and at least half of the answers are given
  testPoint: 3, boss: 50, bossPass: .7,
  speech: 10,       // one speaking point
  discussion: 5,    // the questions after an exercise are discussed (counts when the exercise is checked)
  talk: 15,         // a speaking task is done (counts when the teacher marks the date)
};
export const CHAPTER_PART = .8;
// From this level to the next one. From level 16 the price stays the same, so a unit always brings about two levels.
// Counted for units as big as Unit 1 and one episode with each: level 6 after one unit, 16 after five, 26 after ten.
export const levelCost = (level) => Math.min(1700, 250 + 100 * (level - 1));

export const WEEKLY = [
  { id: "days", name: "Three campfires", text: "Work on the course on 3 different days this week", target: 3, xp: 30, icon: 59 },
  { id: "answers", name: "A full quiver", text: "Fill in 60 answers this week", target: 60, xp: 30, icon: 23 },
];
export const STREAKS = [[2, 20], [4, 40], [8, 80], [12, 120], [20, 200], [30, 300]];   // weeks in a row -> XP

// ------------------------------------------------------------------ treasury
export const RELICS = ["Peacock quill", "Hourglass", "Winged compass", "Book of discoveries", "Astrolabe", "Scholar’s lantern",
  "Emerald tome", "Moon sapphire", "Tower of knowledge", "Winged boot", "Oak leaf", "White stag", "Rune of logic", "Golden python",
  "Clockwork dragon", "Translator’s key", "Voyager’s scroll", "Prism of tongues", "Ruby diary", "Inkwell", "Fire phoenix",
  "Sun disk", "Pearl", "Opal crown", "Forest hourglass", "Watch blades", "Crown of wind", "Celestial sphere", "Stargazer’s telescope",
  "Crystal spire", "Grove grimoire", "Archive owl", "Palace of manuscripts", "Moon stag", "Wind boots", "Pegasus", "Brass scarab",
  "Algorithm cube", "Artificer’s serpent", "Bard’s lyre", "Echo shell", "Bird of paradise", "Chronicler’s seal", "Memory scroll",
  "Tree of tales", "Sky lotus", "Moonstar", "Slumbering dragon", "Castle of eight paths", "Ring of balance"];
// the find of each chapter ("unit/section"); a new chapter without a line here gets one automatically
export const CHAPTER_RELICS = {
  "u1/warmup": 10, "u1/reading": 3, "u1/vocabulary": 15, "u1/grammar1": 1, "u1/grammar2": 49,
  "w1/s1e14": 5, "w1/s1e15": 14, "w1/s1e16": 12, "w1/s1e17": 28, "w1/s1e18": 24, "w1/s3e16": 43,
  "w2/hg1": 9, "w2/hg2": 21, "w2/mj1": 41, "w2/mj2": 20,
};

// ------------------------------------------------------------------ equipment
export const SLOTS = { head: "Circlet", shoulders: "Pauldrons", chest: "Cuirass", arms: "Bracers", boots: "Boots",
  charm: "Amulet", cape: "Cloak", belt: "Belt", ring: "Ring", weapon: "Weapon", tome: "Book", friend: "Pet", scene: "Location" };
export const TIERS = ["Common", "Rare", "Epic", "Legendary"];
// Every thing is bought: first the hero reaches its level, then the student pays price = level × PRICE.
// The gold is enough for about half of all the things, so the student has to choose.
export const PRICE = { item: 35, friend: 50, mount: 60 };

export const ITEMS = [];
const SKILL_IDS = SCHOOLS.map((s) => s.id);
function item(slot, j, name, level, art, shift = 0, bonusTo = null) {
  const rank = level >= 18 ? 3 : level >= 10 ? 2 : level >= 5 ? 1 : 0;
  ITEMS.push({ key: `${slot}:${j}`, slot, j, name, level, art, shift, rank,
    bonus: slot === "scene" ? null : { skill: bonusTo || SKILL_IDS[(ITEMS.length + j) % 6], n: 1 + rank * 2 } });
}
const ladder = (slot, names, levels, arts, shifts = []) =>
  names.forEach((n, j) => item(slot, j, n, levels[j], arts[j], shifts[j] || 0));

ladder("weapon", ["Quill", "Dagger", "Bow", "Sword", "Staff", "Blades", "Dawn spear", "Moonsickle", "Crossbow", "Rune hammer", "Star wand", "Dragonblade", "Forest staff", "Moonstaff"],
  [2, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 22, 3, 10], [40, 41, 23, 42, 22, 42, 43, 44, 45, 46, 21, 47, 20, 21], [0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 0, 0, 12]);
ladder("charm", ["Moon", "Star", "Crystal", "Key", "Comet", "Crown", "Golden leaf", "Tide ring", "Lotus", "Sky eye", "Amber sun", "Eternal flame"],
  [3, 4, 5, 6, 7, 9, 11, 13, 15, 17, 19, 22], [48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]);
const SETS = ["Woodland", "Moonlight", "Amethyst", "Ember"];
const armor = { head: ["Circlet", 0, 9, [2, 5, 11, 18]], shoulders: ["Pauldrons", 1, 10, [3, 6, 12, 19]], chest: ["Cuirass", 5, 14, [4, 7, 13, 20]],
  arms: ["Bracers", 2, 11, [3, 6, 12, 19]], boots: ["Boots", 6, 15, [2, 5, 11, 18]], cape: ["Cloak", 4, 13, [4, 8, 14, 21]],
  belt: ["Belt", 3, 12, [2, 5, 10, 18]], ring: ["Ring", 7, 7, [5, 8, 15, 22]] };
for (const [slot, [label, gold, silver, levels]] of Object.entries(armor))
  // the last two sets have their own sheets: armour-amethyst.webp and armour-ember.webp
  SETS.forEach((set, j) => item(slot, j, `${set} ${label.toLowerCase()}`, levels[j], [gold, silver, "amethyst", "ember"][j], slot === "ring" && j === 1 ? 120 : 0));
item("tome", 0, "Emerald tome", 6, 6, 0, "reading");
item("tome", 1, "Ruby diary", 9, 18, 0, "writing");
// pets sit next to the hero; the number is the cell in pets.webp
["Owlet", "Fox kit", "Raven chick", "Lynx kitten", "Eaglet", "Baby phoenix"].forEach((n, j) => item("friend", j, n, [4, 7, 10, 13, 17, 21][j], j));
// A pet grows up when the hero is PET_GROWS levels above the level of the pet: its adult name and picture
export const PET_GROWS = 5;
export const GROWN = [["Owl", 17], ["Fox", 18], ["Raven", 33], ["Lynx", 35], ["Eagle", 37], ["Phoenix", 19]];
// locations: the picture; the small ones are in scenes.webp in the same order (5 in a row)
export const SCENES = ["scene-forest", "gallery", "scene-night-sky", "scene-dawn-valley", "scene-study", "scene-golden-wood", "scene-waterfall", "scene-observatory", "scene-northern-woods", "scene-eternal-dawn"];
["Forest", "Moonlit library", "Night sky", "Dawn valley", "Study", "Golden wood", "Waterfall", "Observatory", "Northern woods", "Eternal dawn"]
  .forEach((n, j) => item("scene", j, n, [1, 1, 3, 4, 6, 8, 11, 13, 16, 20][j], j));
export const ITEM = Object.fromEntries(ITEMS.map((o) => [o.key, o]));

// Mounts: bought like other things, or won for completed episodes and films in Watch & Talk.
// sheet and cell: the picture (mounts.webp or mounts2.webp, six animals on each)
export const MOUNTS = [
  { key: "mount:wolf", name: "Wolf", sheet: "mounts", cell: 1, level: 5, episodes: 3 },
  { key: "mount:bear", name: "War bear", sheet: "mounts2", cell: 3, level: 7, episodes: 5 },
  { key: "mount:stag", name: "Stag", sheet: "mounts", cell: 3, level: 8, episodes: 6 },
  { key: "mount:leopard", name: "Snow leopard", sheet: "mounts2", cell: 1, level: 10, episodes: 8 },
  { key: "mount:unicorn", name: "Unicorn", sheet: "mounts", cell: 2, level: 11, episodes: 10 },
  { key: "mount:griffin", name: "Griffin", sheet: "mounts2", cell: 0, level: 13, episodes: 13 },
  { key: "mount:panther", name: "Panther", sheet: "mounts", cell: 4, level: 14, episodes: 15 },
  { key: "mount:qilin", name: "Qilin", sheet: "mounts2", cell: 2, level: 16, episodes: 18 },
  { key: "mount:pegasus", name: "Pegasus", sheet: "mounts", cell: 5, level: 18, episodes: 21 },
  { key: "mount:violet", name: "Violet dragon", sheet: "mounts2", cell: 4, level: 21, episodes: 25 },
  { key: "mount:dragon", name: "Dragon", sheet: "mounts", cell: 0, level: 23, episodes: 28 },
  { key: "mount:phoenix", name: "Phoenix", sheet: "mounts2", cell: 5, level: 25, episodes: 32 },
];

// the level that opens each of the 15 portraits; the names are in HEROES
export const PORTRAIT_LEVELS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 14, 16, 18, 20, 23];

// ------------------------------------------------------------------ the journey
// The places on map.webp, one for each unit of the book in its order: name, x and y of the clearing in % of the picture
export const PLACES = [["The shared house", 15, 87.7], ["Market town", 38.2, 86.7], ["Forest camp", 61.3, 86.6], ["Harbour", 84.4, 86],
  ["Theatre", 85.2, 55.4], ["Stone bridge", 62.7, 55.6], ["Mountain village", 37.7, 55.7], ["Lighthouse", 15.1, 56],
  ["Printing house", 16.7, 30.3], ["Observatory", 38.5, 28.1], ["Cliff library", 60.7, 26.9], ["The Great Academy", 85.4, 25.1]];
// The guardian of a unit meets the student at the unit test. A new guardian: a line here and a picture guardian-<unit>.webp
export const GUARDIANS = {
  u1: { name: "Keeper of the Shared House", img: "guardian-u1",
    wait: "“Many people live under my roof. Learn to live together, then come to me with your answers.”",
    open: "“You are here at last. My door is open, and so are my questions.”",
    lost: "“Not yet. Read your answers again: every mistake here is a key to the next door.”",
    won: "“You have earned your key. This house is yours now, too.”" },
};
