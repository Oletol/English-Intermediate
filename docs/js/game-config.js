// The game: names, talents, items and rewards. To rename something, change the text here only;
// the keys (vocab, phrases, "head:0" …) are stored in the database and must stay as they are.

// Raise this number after changing the rules in classify() (game.js): the teacher page then
// rebuilds the exercise index of every unit by itself.
export const INDEX_V = 3;

export const HEROES = {
  "elf-f": { title: "Elven Scholar", img: "hero-f", portraits: "portraits-f", about: "Reads the old scrolls and never leaves a word unlearned." },
  "elf-m": { title: "Elven Ranger", img: "hero-m", portraits: "portraits-m", about: "Follows every trail in the text and always finds the way back." },
};

// ------------------------------------------------------------------ talents
// Six schools. The first talent opens the fork: two specialisations.
// A rank opens in one of two ways: the hero reaches the level (TALENT_LEVELS), or the student
// completes the number of tasks (goals, for ranks 1, 2 and 3). It also costs a talent point.
// A closed exercise counts as completed when at least PASS of its answers are correct.
// xp / gold: which activity gets a bonus (rate per rank).
export const TALENT_LEVELS = { root: [3, 8, 15], fork: [6, 12, 19] };
export const PASS = .6;
export const SCHOOLS = [
  { id: "vocab", name: "Word Hoard", skill: "Vocabulary", icon: 28, color: "#75c6ff", nodes: [
    { key: "vocab", name: "Word Hoard", icon: 28, what: "Completed vocabulary exercises", metric: "ex:vocab", goals: [20, 75, 190], xp: "vocab", rate: .05 },
    { key: "phrases", name: "Phrase Hunter", icon: 51, what: "Completed exercises with phrases and phrasal verbs", metric: "ex:vocab.phrases", goals: [25, 65, 150], xp: "vocab.phrases", rate: .1 },
    { key: "forms", name: "Wordsmith", icon: 45, what: "Completed exercises on word formation, synonyms and opposites", metric: "ex:vocab.forms", goals: [12, 35, 80], gold: "vocab", rate: .1 }] },
  { id: "grammar", name: "Rune Craft", skill: "Grammar", icon: 46, color: "#ffb86b", nodes: [
    { key: "grammar", name: "Rune Craft", icon: 46, what: "Completed grammar exercises", metric: "ex:grammar", goals: [16, 55, 140], xp: "grammar", rate: .05 },
    { key: "tenses", name: "Time Weaver", icon: 26, what: "Completed exercises on tenses", metric: "ex:grammar.tenses", goals: [14, 38, 90], xp: "grammar.tenses", rate: .1 },
    { key: "patterns", name: "Pattern Keeper", icon: 31, what: "Completed exercises on other structures", metric: "ex:grammar.patterns", goals: [14, 38, 90], gold: "grammar", rate: .1 }] },
  { id: "reading", name: "Between the Lines", skill: "Reading and stories", icon: 24, color: "#7fe0c3", nodes: [
    { key: "reading", name: "Between the Lines", icon: 24, what: "Completed exercises on texts, recordings and stories", metric: "ex:reading", goals: [14, 45, 120], xp: "reading", rate: .05 },
    { key: "detail", name: "Truth Seeker", icon: 27, what: "Completed exercises on texts", metric: "ex:reading.detail", goals: [10, 30, 75], xp: "reading.detail", rate: .1 },
    { key: "story", name: "Story Tracker", icon: 29, what: "Completed exercises on films, episodes and recordings", metric: "ex:reading.story", goals: [14, 38, 90], gold: "reading", rate: .1 }] },
  { id: "writing", name: "Golden Quill", skill: "Writing", icon: 25, color: "#de92ff", nodes: [
    { key: "writing", name: "Golden Quill", icon: 25, what: "Texts checked by your teacher", metric: "texts", goals: [4, 13, 32], xp: "writing", rate: .05 },
    { key: "bard", name: "Bard", icon: 40, what: "Words in your checked texts", metric: "words", goals: [1200, 3500, 8000], gold: "writing", rate: .15 },
    { key: "polish", name: "Master Editor", icon: 50, what: "Texts improved after feedback", metric: "revisions", goals: [4, 10, 22], xp: "writing", rate: .1 }] },
  { id: "flame", name: "Steady Flame", skill: "Consistency", icon: 59, color: "#ffd383", nodes: [
    { key: "flame", name: "Steady Flame", icon: 59, what: "Days when you worked on the course", metric: "days", goals: [10, 38, 95], xp: "flame", rate: .05 },
    { key: "weeks", name: "Unbroken Path", icon: 54, what: "Weeks in a row with at least one day of work", metric: "bestWeeks", goals: [6, 14, 28], gold: "flame", rate: .15 },
    { key: "chapters", name: "Last Page", icon: 21, what: "Completed chapters", metric: "chapters", goals: [5, 14, 32], xp: "chapter", rate: .1 }] },
  { id: "speech", name: "Silver Tongue", skill: "Speaking", icon: 49, color: "#ff9db4", nodes: [
    { key: "speech", name: "Silver Tongue", icon: 49, what: "Finished discussions and speaking tasks", metric: "talks", goals: [60, 200, 450], xp: "speech", rate: .05 },
    { key: "fluency", name: "Free River", icon: 55, what: "Points for fluency from your teacher", metric: "speech:fluency", goals: [14, 40, 95], xp: "speech.fluency", rate: .1 },
    { key: "accuracy", name: "Clear Voice", icon: 57, what: "Points for accuracy and pronunciation from your teacher", metric: "speech:accuracy", goals: [14, 40, 95], gold: "speech", rate: .15 }] },
];
export const TALENTS = SCHOOLS.flatMap((s) => s.nodes.map((n, i) => ({ ...n, school: s.id, parent: i ? s.nodes[0].key : null, levels: TALENT_LEVELS[i ? "fork" : "root"] })));
export const RANKS = 3;
export const ROMAN = ["", "I", "II", "III"];
// what is counted for a talent: one, many (for "4 more exercises to Rune Craft II")
export const METRIC_WORDS = { ex: ["exercise", "exercises"], texts: ["text", "texts"], words: ["word", "words"], revisions: ["improved text", "improved texts"],
  days: ["day", "days"], bestWeeks: ["week in a row", "weeks in a row"], chapters: ["chapter", "chapters"], talks: ["discussion", "discussions"], speech: ["speaking point", "speaking points"] };
export const POINTS_PER_LEVEL = 1;

// ------------------------------------------------------------------ experience
export const XP = {
  answer: 1,        // an answer in a checked exercise
  correct: 2,       // … and it is correct
  openItem: 4,      // a sentence or a short answer checked by the teacher
  text: 40,         // a text of the required length (a shorter one gets a part of it)
  revision: 15,     // the text was improved after feedback and checked again
  chapter: 30,      // every exercise of a section is checked and at least half of the answers are given
  testPoint: 3, boss: 50, bossPass: .7,
  speech: 10,       // one speaking point
  discussion: 5,    // the questions after an exercise are discussed (counts when the exercise is checked)
  talk: 15,         // a speaking task is done (counts when the teacher marks the date)
};
// From this level to the next one. With about 500 XP a week (two lessons and homework):
// level 5 in a month, level 10 in three months, level 20 in about ten months.
export const levelCost = (level) => 250 + 100 * (level - 1);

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
  SETS.forEach((set, j) => item(slot, j, `${set} ${label.toLowerCase()}`, levels[j], j === 1 || j === 2 ? silver : gold,
    slot === "ring" ? [0, 120, 190, -72][j] : [0, 0, 55, -38][j]));
item("tome", 0, "Emerald tome", 6, 6, 0, "reading");
item("tome", 1, "Ruby diary", 9, 18, 0, "writing");
// pets sit next to the hero; the number is the cell in pets.webp
["Owlet", "Fox kit", "Raven chick", "Lynx kitten", "Eaglet", "Baby phoenix"].forEach((n, j) => item("friend", j, n, [4, 7, 10, 13, 17, 21][j], j));
// scenes: a picture and a colour shift
export const SCENES = [["glade", 0], ["gallery", 0], ["stars", 0], ["vale", 0], ["study", 30], ["glade", 295], ["vale", 150], ["stars", 55], ["glade", 65], ["vale", 250]];
["Forest", "Moonlit library", "Night sky", "Dawn valley", "Study", "Golden wood", "Waterfall", "Observatory", "Northern woods", "Eternal dawn"]
  .forEach((n, j) => item("scene", j, n, [1, 1, 3, 4, 6, 8, 11, 13, 16, 20][j], j));
export const ITEM = Object.fromEntries(ITEMS.map((o) => [o.key, o]));

// Mounts: bought like other things, or won for completed episodes and films in Watch & Talk. cell in mounts.webp
export const MOUNTS = [
  { key: "mount:wolf", name: "Wolf", cell: 1, level: 5, episodes: 3 },
  { key: "mount:stag", name: "Stag", cell: 3, level: 8, episodes: 6 },
  { key: "mount:unicorn", name: "Unicorn", cell: 2, level: 11, episodes: 10 },
  { key: "mount:panther", name: "Panther", cell: 4, level: 14, episodes: 15 },
  { key: "mount:pegasus", name: "Pegasus", cell: 5, level: 18, episodes: 21 },
  { key: "mount:dragon", name: "Dragon", cell: 0, level: 23, episodes: 28 },
];

// 15 portraits on each sheet: name and the level that opens it
export const PORTRAITS = ["Wanderer", "Herbalist", "Keeper", "Messenger", "Pathfinder", "Alchemist", "Enchanter", "Stargazer",
  "Cartographer", "Navigator", "Knight", "Dragon tamer", "Frost mage", "Forest guardian", "Sovereign"];
export const PORTRAIT_LEVELS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 14, 16, 18, 20, 23];
