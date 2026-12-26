// How the hero, the equipment and the talent tree are drawn. Used by the student page and the Teacher's Edition.
import { esc } from "./common.js?v=20261224j";
import { HEROES, SCHOOLS, TALENTS, RANKS, ROMAN, PASS, XP, POINTS_PER_LEVEL, POINTS_PER_GUARDIAN, CHAPTER_PART, RELICS, SLOTS, TIERS, ITEMS, ITEM, SCENES, MOUNTS, PORTRAIT_LEVELS, PLACES, GUARDIANS, GROWN } from "./game-config.js?v=20261224j";
import { talentState, priceOf, levelFor, canBuy, petGrows } from "./game.js?v=20261224j";

const IMG = "img/game/";
const url = (n) => new URL(`${IMG}${n}.webp`, document.baseURI).href;

// ------------------------------------------------------------------ pictures from the sheets
// [x, y, width, height] of every object on a 460-unit sheet
const CROP = [
  [3, 30, 110, 58], [121, 5, 106, 106], [261, 2, 54, 109], [347, 26, 109, 76],
  [1, 117, 112, 109], [136, 116, 72, 111], [250, 117, 68, 109], [351, 128, 100, 84],
  [11, 234, 96, 109], [117, 254, 112, 61], [234, 234, 108, 106], [374, 231, 57, 110],
  [3, 375, 111, 69], [116, 346, 114, 110], [253, 345, 71, 110], [369, 346, 64, 110],
  [12, 7, 103, 106], [128, 6, 86, 106], [242, 3, 95, 111], [346, 1, 113, 113],
  [21, 118, 74, 111], [132, 117, 79, 112], [247, 116, 81, 113], [363, 116, 78, 112],
];
export function sprite(n, deg = 0) {
  const [x, y, w, h] = n >= 48 ? [(n % 4) * 115 + 2, (Math.floor((n - 48) / 4) * 460) / 3 + 1, 111, 150]
    : CROP[n] || [(n % 4) * 115 + 1, Math.floor((n % 16) / 4) * 115 + 1, 113, 113];
  const file = ["items", "magic", "more", "pendants"][Math.floor(n / 16)];
  return `<i class="piece" aria-hidden="true" style="--aspect:${w / h};background-image:url(${url(file)});background-size:${46000 / w}% ${46000 / h}%;background-position:${(x * 100) / (460 - w)}% ${(y * 100) / (460 - h)}%${deg ? `;filter:hue-rotate(${deg}deg)` : ""}"></i>`;
}
function creature(sheet, cell) {
  const steed = sheet !== "pets", split = steed ? 489 : 472, h = cell < 3 ? split : 1024 - split;
  return `<i class="piece creature ${steed ? "steed" : "pet"}" aria-hidden="true" style="--aspect:${512 / h};background-image:url(${url(sheet)});background-size:300% ${102400 / h}%;background-position:${(cell % 3) * 50}% ${cell < 3 ? 0 : 100}%"></i>`;
}
export const relic = (n) => `<i class="piece relic" aria-hidden="true" style="background-image:url(${url("relics")});background-position:${((n % 10) * 100) / 9}% ${Math.floor(n / 10) * 25}%"></i>`;
const cuirass = (j, deg) => `<i class="piece" aria-hidden="true" style="--aspect:.735;background-image:url(${url("cuirass")});background-size:200% 100%;background-position:${j * 100}% 0${deg ? `;filter:hue-rotate(${deg}deg)` : ""}"></i>`;
// round medallions: talents.webp (3 × 6, one row for each school) and rewards.webp (3 × 2)
const medal = (sheet, n, rows, inside = "") => `<i class="piece medal" aria-hidden="true" style="background-image:url(${url(sheet)});background-size:300% ${rows * 100}%;background-position:${(n % 3) * 50}% ${(Math.floor(n / 3) * 100) / (rows - 1)}%">${inside}</i>`;
export const talentIcon = (n) => medal("talents", n, 6);
const REWARD = { level: 0, talent: 1, quest: 2, chest: 3, open: 4 };
export const rewardIcon = (name, inside) => medal("rewards", REWARD[name], 2, inside);
const COIN = `<i class="coin" aria-hidden="true"></i>`;
const sceneStyle = (o) => `background-image:url(${url(SCENES[o.art])})`;
// [x, y, width, height] of every piece on the 1254-unit sheets of the Amethyst and Ember sets
const PIECES = ["head", "shoulders", "chest", "chest-m", "arms", "boots", "cape", "belt", "ring"];
const ARMOUR = {
  amethyst: [[40, 141, 335, 161], [461, 46, 331, 328], [938, 46, 213, 329], [82, 455, 254, 345], [543, 460, 167, 336], [950, 465, 188, 333], [43, 887, 330, 319], [461, 945, 329, 203], [885, 906, 329, 280]],
  ember: [[43, 115, 332, 177], [462, 44, 331, 331], [939, 40, 216, 334], [82, 455, 253, 344], [545, 462, 160, 331], [947, 460, 199, 336], [43, 882, 337, 324], [460, 930, 337, 231], [883, 896, 331, 291]],
};
function armour(set, piece) {
  const [x, y, w, h] = ARMOUR[set][PIECES.indexOf(piece)];
  return `<i class="piece" aria-hidden="true" style="--aspect:${w / h};background-image:url(${url(`armour-${set}`)});background-size:${125400 / w}% ${125400 / h}%;background-position:${(x * 100) / (1254 - w)}% ${(y * 100) / (1254 - h)}%"></i>`;
}
// a pet and its adult form: the hero has to be a few levels above the level of the pet
const grown = (o, h) => o?.slot === "friend" && h.level >= petGrows(o);
export const itemName = (o, h) => (grown(o, h) ? GROWN[o.j][0] : o.name);
// h: the hero with its level; the pictures of men's cuirasses and grown pets depend on it
function art(o, { hero, level }) {
  if (o.slot === "tome") return relic(o.art);
  if (o.slot === "friend") return grown(o, { level }) ? sprite(GROWN[o.j][1]) : creature("pets", o.art);
  if (o.slot === "scene") return `<i class="piece place" style="background-position:${(o.art % 5) * 25}% ${Math.floor(o.art / 5) * 100}%"></i>`;
  if (ARMOUR[o.art]) return armour(o.art, o.slot === "chest" && hero.endsWith("-m") ? "chest-m" : o.slot);
  if (o.slot === "chest" && hero.endsWith("-m")) return cuirass(o.j, o.shift);
  return sprite(o.art, o.shift);
}
export const portrait = (hero, n) => `<i class="hero-face" role="img" aria-label="${esc(HEROES[hero].names[n])}" style="background-image:url(${url(HEROES[hero].portraits)});background-position:${(n % 5) * 25}% ${Math.floor(n / 5) * 50}%"></i>`;

const bonusText = (o) => (o.bonus ? `+${o.bonus.n} ${SCHOOLS.find((s) => s.id === o.bonus.skill).name}` : "Scenery");
const bar = (v, max, label = "") => `<div class="hbar" ${label ? `role="img" aria-label="${esc(label)}"` : ""}><i style="width:${max > 0 ? Math.max(0, Math.min(100, (100 * v) / max)).toFixed(1) : 0}%"></i></div>`;
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// ------------------------------------------------------------------ the figure
// [x, y, width, height, angle, mirrored] on a 533 × 800 figure;
// weapon and pet: how far they move from their place beside the elves, because every hero holds the hand differently
const FIT = {
  "elf-f": {
    cape: [62, 123, 405, 627], chest: [202, 106, 136, 208], belt: [214, 229, 112, 65],
    shoulders: [[164, 119, 78, 72, -6], [302, 121, 71, 69, 8, true]], arms: [[114, 215, 47, 82, 99], [347, 251, 48, 112, -20]],
    head: [241, 15, 75, 22, -4], charm: [241, 122, 61, 83], ring: [391.5, 389, 10.5, 9, 16], tome: [370.5, 378, 27, 110, 7],
    legs: [[195, 597, 100, 788, 6], [308, 598, 101, 800, -2]],
  },
  "elf-m": {
    cape: [48, 112, 440, 640], chest: [188, 112, 172, 208], belt: [198, 291, 140, 60],
    shoulders: [[142, 118, 92, 84, -6], [312, 120, 88, 82, 8, true]], arms: [[108, 215, 61, 90, 98], [344, 254, 64, 114, -17]],
    head: [225, 15, 84, 24, -7], charm: [240, 116, 62, 84], ring: [391, 392, 11, 9, 16], tome: [372, 380, 27, 110, 7],
    legs: [[185, 596, 105, 789, 3], [308, 597, 104, 800, -2]],
  },
  "mage-f": {
    weapon: [22, -58], pet: [22, 0],
    cape: [66, 130, 405, 624], chest: [202, 112, 134, 200], belt: [212, 230, 114, 64],
    shoulders: [[164, 124, 76, 70, -6], [299, 124, 72, 70, 8, true]], arms: [[119, 196, 46, 80, 144], [338, 262, 46, 101, -30]],
    head: [234, 27, 66, 22, 0], charm: [239, 126, 61, 83], ring: [404, 392, 10.5, 9, -20], tome: [426, 317, 25, 96, -110],
    legs: [[192, 578, 95, 796, 3], [317, 579, 95, 797, -4]],
  },
  "mage-m": {
    weapon: [0, 31], pet: [30, 0],
    cape: [51, 118, 440, 640], chest: [195, 118, 152, 200], belt: [203, 290, 138, 58],
    shoulders: [[154, 126, 84, 78, -6], [304, 126, 82, 76, 8, true]], arms: [[105, 231, 55, 83, 84], [355, 268, 55, 92, -35]],
    head: [242, 28, 56, 19, 0], charm: [241, 118, 62, 84], ring: [427, 376, 10, 9, -35], tome: [444, 302, 25, 96, -110],
    legs: [[198, 558, 105, 795, 7], [310, 558, 104, 782, -1]],
  },
  "dragonkin-f": {
    weapon: [-7, 36], pet: [44, 0],
    cape: [66, 136, 405, 622], chest: [202, 116, 136, 204], belt: [219, 232, 109, 64],
    shoulders: [[157, 132, 78, 72, -6], [302, 132, 74, 70, 8, true]], arms: [[107, 236, 54, 88, 73], [351, 272, 54, 89, -40]],
    head: [239, 40, 62, 20, 0], charm: [240, 124, 61, 83], ring: [431, 378, 10, 9, -35], tome: [447, 304, 25, 96, -110],
    legs: [[189, 564, 101, 796, 7], [336, 564, 101, 796, -5]],
  },
  "dragonkin-m": {
    weapon: [-8, 44], pet: [44, 0],
    cape: [47, 124, 440, 640], chest: [181, 124, 172, 208], belt: [194, 282, 146, 60],
    shoulders: [[143, 132, 92, 84, -6], [304, 132, 90, 82, 8, true]], arms: [[99, 242, 62, 92, 81], [359, 271, 65, 112, -23]],
    head: [232, 36, 65, 20, 0], charm: [236, 122, 62, 84], ring: [415, 418, 11, 9, 16], tome: [397, 404, 27, 110, 7],
    legs: [[194, 569, 112, 795, 6], [331, 569, 111, 795, -5]],
  },
  "foxfolk-f": {
    weapon: [10, 33], pet: [0, 0],
    cape: [60, 148, 405, 612], chest: [197, 126, 138, 202], belt: [212, 236, 112, 64],
    shoulders: [[170, 143, 74, 70, -6], [295, 144, 70, 68, 8, true]], arms: [[125, 238, 50, 84, 81], [339, 261, 53, 92, -48]],
    head: [242, 48, 60, 20, -14], charm: [235, 136, 61, 83], ring: [430, 362, 10, 9, -40], tome: [444, 287, 25, 96, -110],
    legs: [[174, 584, 98, 796, 10], [289, 584, 97, 794, 2]],
  },
  "foxfolk-m": {
    weapon: [3, 58], pet: [0, 0],
    cape: [27, 150, 440, 612], chest: [174, 140, 142, 200], belt: [191, 297, 114, 56],
    shoulders: [[143, 150, 78, 74, -6], [278, 150, 76, 72, 8, true]], arms: [[105, 253, 54, 84, 64], [339, 252, 52, 91, -63]],
    head: [226, 56, 60, 20, 8], charm: [222, 144, 62, 84], ring: [446, 314, 10, 9, -60], tome: [437, 258, 26, 90, -92],
    legs: [[172, 592, 97, 795, 5], [292, 592, 98, 795, -3]],
  },
};
// Shaft centre and width multiplier for Woodland, Moonlight, Amethyst and Ember.
const BOOT_PROFILES = [[0.635, 1], [0.615, 0.98], [0.625, 0.96], [0.64, 0.96]];

// Each leg gives [shin centre, seam height, boot width, sole height, tilt].
// Place the seam inside the opaque shaft, below the lowest point of the cuff.
// The centre of the shaft is offset from the toe, even on a mirrored boot.
function bootBox([shin, seam, width, sole, angle], side, set) {
  const [centre, scale] = BOOT_PROFILES[set];
  const w = width * scale;
  const seamFraction = 0.16;
  const h = (sole - seam) / (1 - seamFraction);
  const rise = (0.5 - seamFraction) * h;
  const radians = angle * Math.PI / 180;
  const offset = (centre - 0.5) * w * (side ? -1 : 1);
  const x = shin - w / 2 - offset * Math.cos(radians) - rise * Math.sin(radians);
  const y = seam - h / 2 - offset * Math.sin(radians) + rise * Math.cos(radians);
  return [x, y, w, h, angle, side === 1];
}

function figure(who) {
  const { hero, gear } = who;
  const F = FIT[hero], [wx, wy] = F.weapon || [0, 0], sel = (k) => (gear[k] === undefined ? null : ITEM[`${k}:${gear[k]}`]);
  const part = (o, [x, y, w, h, a = 0, flip = false], cls = "") =>
    `<span class="part layer-${o.slot} ${cls}" style="left:${x / 5.33333}%;top:${y / 8}%;width:${w / 5.33333}%;height:${h / 8}%;transform:rotate(${a}deg) scaleX(${flip ? -1 : 1})">${art(o, who)}${o.slot === "head" ? art(o, who) : ""}</span>`;
  const metal = (o) => (o.j === 1 || o.j === 2 ? "moonRim" : "sunRim");
  const layer = (k, cls = "") => {
    const o = sel(k);
    if (!o) return "";
    const box = F[k];
    return (Array.isArray(box[0]) ? box : [box]).map((b) => part(o, b, `${metal(o)} ${cls}`)).join("");
  };
  const w = sel("weapon"), boots = sel("boots"), tome = sel("tome"), pet = sel("friend");
  let weapon = `<span class="shaft walkingStick"></span>`;
  if (w) {
    // Keep the grip in place when a raised hand leaves less room above it.
    const j = w.j, lift = Math.max(0, -wy);
    if ([4, 10, 12, 13].includes(j)) weapon = `<span class="shaft"></span>` + part(w, [43, 32 + lift, 94, 152 - lift], "enchanted");
    else if (j === 0) weapon = part(w, [47.3, 25 + lift, 103, 198 - lift], "heldQuill");
    else if (j === 2) weapon = part(w, [89.5 - 53.75 * 2.64, 241 - 46 * 2.64, 78 * 2.64, 112 * 2.64, 30, true]);
    else if (j === 6) weapon = part(w, [14, 14 + lift, 152, 742 - Math.abs(wy)]);
    else if (j === 8) weapon = part(w, [-20, 55, 218, 237]);
    else if ([1, 3, 5, 11].includes(j)) weapon = part(w, [33, j === 1 ? 195 : 170, 113, j === 1 ? 266 : 380]) + (j === 5 ? part(w, [268 - wx, 62 - wy, 94, 320, 26, true]) : "");
    else weapon = part(w, [12, 20 + lift, 155, 262 - lift]);
  }
  const [left, right] = F.legs.map((leg) => leg[1] / 8 + "%");
  const trim = boots ? ` style="clip-path:polygon(0 0,100% 0,100% ${right},50% ${right},50% ${left},0 ${left})"` : "";
  return `<div class="doll ${hero}" aria-hidden="true" style="--rig:url(${url(HEROES[hero].img)})">
    ${layer("cape")}<span class="grip" style="transform:translate(${wx / 5.33333}%,${wy / 8}%)">${weapon}</span><span class="baseElf"${trim}></span>
    ${w?.j === 0 ? `<span class="quillGrip"></span>` : ""}
    ${boots ? F.legs.map((leg, side) => part(boots, bootBox(leg, side, boots.j), metal(boots))).join("") : ""}
    ${layer("chest")}${layer("belt")}${layer("shoulders")}${layer("arms")}${layer("head")}${layer("charm")}
    ${tome ? `<span class="part layer-tome" style="left:${F.tome[0] / 5.33333}%;top:${F.tome[1] / 8}%;width:${F.tome[2] / 5.33333}%;height:${F.tome[3] / 8}%;transform:rotate(${F.tome[4]}deg)"><i class="piece" style="background-image:url(${url("spines")});background-size:559.82% 100%;background-position:${tome.j ? 76.408 : 23.592}% 0"></i></span><span class="overBook"></span>` : ""}
    ${layer("ring", "enchanted")}
    ${pet ? part(pet, [340 + (F.pet?.[0] || 0), 612, 168, 168], "familiar") : ""}
  </div>`;
}

// ------------------------------------------------------------------ pages
export const HERO_TABS = { character: "Character", map: "Map", talents: "Talents", quests: "Quests", shop: "Equipment", mounts: "Mounts", treasury: "Treasury", portraits: "Portraits" };

export function pickerHTML(picked) {
  return `<section class="parchment picker"><h2>Choose your hero</h2>
    <p>Your hero grows with your English: every checked exercise brings experience, talents and gold. <b>You choose once</b>, so take your time.</p>
    <div class="pick-grid">${Object.entries(HEROES).map(([id, h]) => `<button type="button" class="pick ${picked === id ? "on" : ""}" data-hero="pick" data-id="${id}" aria-pressed="${picked === id}">
      <span class="pick-art" style="background-image:linear-gradient(#0a142930,#0a1429c0),url(${url("scene-forest")})"><i style="background-image:url(${url(h.img)})"></i></span>
      <strong>${esc(h.title)}</strong><small>${esc(h.about)}</small></button>`).join("")}</div>
    <button type="button" class="gbtn gold big" data-hero="choose" ${picked ? "" : "disabled"}>${picked ? `Begin as the ${esc(HEROES[picked].title)}` : "Choose a hero"}</button></section>`;
}

function slotTile(o, h, { worn = false, act = "wear", off = false } = {}) {
  const tip = [itemName(o, h), TIERS[o.rank], bonusText(o), worn ? "worn" : ""].filter(Boolean).join(" · ");
  return `<button type="button" class="socket q${o.rank} ${worn ? "hasGear" : ""}" title="${esc(tip)}" aria-label="${esc(tip)}" ${off ? "disabled" : ""} data-hero="${act}" data-id="${o.key}">${art(o, h)}</button>`;
}
function levelPanel(h) {
  return `<section class="parchment"><h2>To level ${h.level + 1}</h2>
    <div class="hline"><small>Experience</small><span>${h.into} / ${h.need}</span></div>${bar(h.into, h.need, "Experience")}
    <div class="hline"><small>This week</small><span>${plural(h.weekly[0].value, "day")} · ${plural(h.weekly[1].value, "answer")}</span></div>
    ${h.pending ? `<p class="wait">✦ ${[h.pendingTasks ? plural(h.pendingTasks, "exercise") : "", h.talksWaiting ? plural(h.talksWaiting, "discussion") : ""].filter(Boolean).join(" and ")} waiting for your teacher: up to <b>+${h.pending} XP</b></p>` : ""}</section>`;
}
function skillsPanel(h) {
  return `<section class="parchment"><h2>Attributes</h2><table class="hnum"><thead><tr><th></th><th>Base</th><th>Gear</th><th>Total</th></tr></thead><tbody>
    ${h.skills.map((s) => `<tr><th>${talentIcon(s.icon)}<span>${esc(s.name)}<small>${esc(s.skill)}</small></span></th><td>${s.base}</td><td class="plus">+${s.plus}</td><td><b>${s.base + s.plus}</b></td></tr>`).join("")}</tbody></table>
    <small>Gear bonuses do not affect XP or unlocks.</small></section>`;
}
export function characterPage(h, name, slot, { readOnly = false } = {}) {
  const rack = (keys) => keys.map((k) => {
    const o = h.gear[k] === undefined ? null : ITEM[`${k}:${h.gear[k]}`];
    if (o) return slotTile(o, h, { off: readOnly });
    return `<button type="button" class="socket vacant" ${readOnly ? "disabled" : ""} data-hero="slot" data-id="${k}" title="${SLOTS[k]}: empty" aria-label="${SLOTS[k]}: empty">${art(ITEM[`${k}:0`], { hero: h.hero, level: 1 })}</button>`;
  }).join("");
  const own = ITEMS.filter((o) => h.owns(o.key) && (!slot || o.slot === slot));
  const slots = Object.keys(SLOTS).filter((k) => ITEMS.some((o) => o.slot === k && h.owns(o.key)));
  return `<div class="fittingRoom"><div class="parchment stage">
      <div class="gallery"><div class="landscape" style="${sceneStyle(ITEM[`scene:${h.gear.scene}`])}"></div>
        <div class="embers">${Array.from({ length: 14 }, (_, i) => `<i style="left:${((i * 41 + 8) % 91) + 4}%;top:${((i * 17 + 10) % 80) + 8}%;animation-delay:-${(i * 0.39).toFixed(2)}s"></i>`).join("")}</div>
        <div class="characterName"><h1>${esc(name)}</h1>Level ${h.level} · ${esc(HEROES[h.hero].title)}${h.mount ? ` · rides a ${esc(h.mount.name.toLowerCase())}` : ""}</div>
        ${figure(h)}
        <div class="rack leftRack">${rack(["head", "shoulders", "chest", "arms", "boots"])}</div>
        <div class="rack rightRack">${rack(["charm", "cape", "belt", "ring", "weapon"])}</div></div>
      <div class="bag"><div class="bagHead"><b>Inventory</b><span>${COIN}${h.gold} gold</span></div>
        ${readOnly ? "" : `<small>Tap an item to put it on. Tap it again to take it off.</small>
        <div class="htabs small"><button type="button" class="${slot ? "" : "on"}" data-hero="slot" data-id="">All</button>${slots.map((k) => `<button type="button" class="${slot === k ? "on" : ""}" data-hero="slot" data-id="${k}">${SLOTS[k]}</button>`).join("")}</div>`}
        <div class="owned">${own.map((o) => slotTile(o, h, { worn: h.gear[o.slot] === o.j, off: readOnly })).join("") || `<small>Nothing here yet. Reach level 2 and buy your first thing in the shop.</small>`}</div>
        ${readOnly ? "" : `<div class="bagFoot"><a class="gbtn" href="#hero/shop">Equipment shop</a><a class="gbtn" href="#hero/mounts">Mounts</a></div>`}</div></div>
    <aside class="panels">${levelPanel(h)}${skillsPanel(h)}
      ${readOnly ? "" : `<section class="parchment"><h2>Talents</h2><p>${h.points ? `You have <b>${plural(h.points, "free point")}</b>.` : `Every new level brings ${plural(POINTS_PER_LEVEL, "point")}.`}</p><a class="gbtn ${h.points ? "gold" : ""}" href="#hero/talents">Talent tree</a></section>`}</aside></div>`;
}

function effectText(t) {
  const pct = Math.round(t.rate * 100), key = t.xp || t.gold, sc = SCHOOLS.find((s) => s.id === key.split(".")[0]);
  const from = key === "chapter" ? "completed chapters" : key.includes(".") ? "these tasks" : sc.skill.toLowerCase();
  return `+${pct}% ${t.xp ? "XP" : "gold"} from ${from} per rank`;
}
export function talentsPage(h, focus, { readOnly = false } = {}) {
  const tile = (t) => {
    const s = talentState(h, t);
    return `<button type="button" class="runeNode ${s.rank ? "learnt" : "dormant"} ${s.can ? "available" : ""}" data-hero="talent" data-id="${t.key}" aria-pressed="${focus === t.key}" title="${esc(t.what)}">
      <span class="runeArt">${talentIcon(t.icon)}<b>${s.rank}/${RANKS}</b></span><strong>${esc(t.name)}</strong><small>${s.full ? "Mastered" : s.open ? (s.parentOk ? "Open" : "Learn the first talent") : `Level ${s.level} or ${s.value} / ${s.goal}`}</small>${bar(s.full || s.open ? 1 : Math.max(s.value / s.goal, h.level / s.level), 1)}</button>`;
  };
  const detail = (t) => {
    const s = talentState(h, t);
    const need = [s.parentOk ? "" : `First learn “${TALENTS.find((x) => x.key === t.parent).name}”`, s.open ? "" : `Reach level ${s.level} or ${s.goal - s.value} more to go`, h.points ? "" : "You need a talent point"].filter(Boolean).join(" · ");
    return `<div class="studyInfo" aria-live="polite"><b>${esc(t.name)} · ${s.rank}/${RANKS}</b><small>${s.full ? `${esc(t.what)}: ${s.value}` : `Opens at level ${s.level} or here: ${esc(t.what.charAt(0).toLowerCase() + t.what.slice(1))}, ${s.value} / ${s.goal}`}</small>
      <small>${effectText(t)}${h.gains[t.key] ? ` · now +${h.gains[t.key]} ${t.xp ? "XP" : "gold"}` : ""}</small>
      ${s.full ? "<small>Mastered</small>" : readOnly ? "" : s.can ? `<button type="button" class="gbtn gold" data-hero="learn" data-id="${t.key}">Learn for 1 point</button>` : `<small>${need}</small>`}</div>`;
  };
  return `<div class="treePage"><section class="parchment"><h2>Talent tree</h2><p><b>${plural(h.points, "free point")}</b> · ${h.spent} of ${TALENTS.length * RANKS} learnt</p>
      <p>The first talent opens the fork below it. Each rank opens when you reach its level or complete enough tasks, whichever comes first. An exercise counts when at least ${PASS * 100}% of the answers are correct. Every level brings only ${plural(POINTS_PER_LEVEL, "point")}, and a won unit test brings ${POINTS_PER_GUARDIAN} more, so choose your path.</p>
      ${h.spent && !readOnly ? `<button type="button" class="gbtn" data-hero="reset-talents">Reset talents (free)</button>` : ""}</section>
    <div class="branches">${SCHOOLS.map((sc) => {
      const [root, ...fork] = TALENTS.filter((t) => t.school === sc.id), picked = [root, ...fork].find((t) => t.key === focus);
      return `<section class="parchment branch" style="--shine:${sc.color}"><h3>${esc(sc.skill)}</h3><div class="runePath ${h.ranks[root.key] ? "lit" : ""}">${tile(root)}<div class="fork">${fork.map(tile).join("")}</div>${picked ? detail(picked) : ""}</div></section>`;
    }).join("")}</div></div>`;
}

// ------------------------------------------------------------------ the map of the journey
const guardianFace = (unit) => `<i class="piece guardFace" aria-hidden="true" style="background-image:url(${url(GUARDIANS[unit].img)})"></i>`;
function guardian(h, unit) {
  const g = GUARDIANS[unit];
  if (!g) return "";
  const tests = h.bosses.filter((b) => b.unit === unit);
  const now = tests.find((b) => b.open && b.score === null), state = now ? "open" : tests.some((b) => b.won) ? "won" : tests.some((b) => b.score !== null) ? "lost" : "wait";
  return `<section class="parchment guardian"><img src="${url(g.img)}" alt="${esc(g.name)}" width="613" height="1100"><div><h2>${esc(g.name)}</h2><p>${esc(g[state])}</p>
    <small>${{ wait: "The guardian of this unit meets you at the unit test.", open: "Your test is open.", lost: "The test is checked. Look at your answers.", won: `You have passed the test and won ${plural(POINTS_PER_GUARDIAN, "talent point")}.` }[state]}</small>
    ${now ? `<a class="gbtn gold" href="#test/${esc(now.key)}">Go to the test</a>` : ""}</div></section>`;
}
function mapPage(h) {
  const stops = h.journey.map((u, i) => ({ ...u, i, open: h.chapters.some((c) => c.unit === u.id && c.open), full: u.total > 0 && u.done === u.total }));
  // the hero stands at the first open unit that is not finished, or at the last finished one
  const here = stops.find((u) => u.open && !u.full) || stops.filter((u) => u.full).pop() || null;
  const next = (u) => h.chapters.find((c) => c.unit === u.id && c.open && !c.done) || h.chapters.find((c) => c.unit === u.id && c.open);
  const label = (u) => (u.full ? "complete" : u.open ? `${u.done} of ${plural(u.total, "chapter")}` : u.soon ? "coming soon" : "not open yet");
  return `<section class="parchment"><h2>The road to the Great Academy</h2><p>Each unit of the book is a place on this road. Finish its chapters and move on to the next one.</p>
      <div class="mapScroll" tabindex="0" role="group" aria-label="Map"><div class="worldMap" style="background-image:url(${url("map")})">${PLACES.map(([place, x, y], i) => {
        const u = stops[i], tip = u ? `${place} · Unit ${i + 1}: ${u.title} · ${label(u)}` : `${place} · still ahead`, at = `style="left:${x}%;top:${y}%" title="${esc(tip)}"`;
        const inside = u && here?.i === i ? portrait(h.hero, h.portrait) : `<b>${u?.full ? "✓" : i + 1}</b>`;
        const cls = `stop ${u?.full ? "full" : u?.open ? "open" : "ahead"} ${u && here?.i === i ? "here" : ""}`;
        return u?.open ? `<a class="${cls}" ${at} aria-label="${esc(tip)}" href="#${esc(next(u).key)}">${inside}</a>` : `<span class="${cls}" ${at}>${inside}</span>`;
      }).join("")}</div></div>
      ${stops.map((u) => `<article class="quest"><span class="stopNo ${u.full ? "full" : ""}">${u.full ? "✓" : u.i + 1}</span><div>${u.open ? `<a href="#${esc(next(u).key)}"><strong>${esc(u.title)}</strong></a>` : `<strong>${esc(u.title)}</strong>`}<small>${PLACES[u.i][0]} · ${label(u)}</small>${u.open ? bar(u.done, u.total) : ""}</div></article>`).join("")}</section>
    ${here ? guardian(h, here.id) : ""}`;
}

export function questRow(q) {
  return `<article class="quest ${q.done ? "done" : ""}"><span class="socket q1">${relic(Number(q.relic) || 0)}</span><div><strong>${esc(q.title)}</strong><small>${q.done ? "Completed" : "From your teacher"} · +${Number(q.xp) || 0} XP · ${esc(RELICS[Number(q.relic) || 0])}</small></div><span class="mark">${q.done ? "✓" : ""}</span></article>`;
}
function questsPage(h) {
  const next = h.chapters.filter((c) => !c.done && c.open).slice(0, 4);
  return `<div class="hgrid2"><section class="parchment"><h2>Quests of the week</h2>${h.weekly.map((q) => `<article class="quest ${q.value >= q.target ? "done" : ""}"><span class="socket q0">${sprite(q.icon)}</span><div><strong>${esc(q.name)}</strong><small>${esc(q.text)} · +${q.xp} XP</small>${bar(q.value, q.target)}<small>${Math.min(q.value, q.target)} / ${q.target}${q.times ? ` · completed ${q.times === 1 ? "once" : q.times + " times"}` : ""}</small></div><span class="mark">${q.value >= q.target ? "✓" : ""}</span></article>`).join("")}
      <div class="hline"><small>Weeks in a row</small><span>${h.streak.now} · best ${h.streak.best}</span></div><small>A missed week takes nothing away: your best result stays.</small></section>
    <section class="parchment"><h2>Quests from your teacher</h2>${h.quests.map(questRow).join("") || `<p>No quests yet. Your teacher can give you one at any time.</p>`}</section>
    <section class="parchment"><h2>Chapters</h2><p>Do at least ${Math.round(CHAPTER_PART * 100)}% of the exercises of a section to complete the chapter: +${XP.chapter} XP and a find for the treasury.</p>
      ${next.map((c) => `<article class="quest"><span class="reward">${rewardIcon("chest")}</span><div><a href="#${esc(c.key)}"><strong>${esc(c.title)}</strong></a><small>${esc(c.subtitle)}</small>${bar(c.checked, c.need)}<small>${c.checked} of ${c.need} exercises checked</small></div></article>`).join("") || `<p>All open chapters are complete.</p>`}</section>
    <section class="parchment"><h2>Bosses</h2><p>A test is a boss. Score ${XP.bossPass * 100}% or more to win: +${XP.boss} XP on top of the points for your answers, and ${plural(POINTS_PER_GUARDIAN, "talent point")} for the unit.</p>
      ${h.bosses.map((b) => `<article class="quest ${b.won ? "done" : ""}"><span class="socket q3 ${b.won || GUARDIANS[b.unit] ? "" : "dim"}">${GUARDIANS[b.unit] ? guardianFace(b.unit) : relic(47)}</span><div><strong>${esc(b.title)}</strong>${GUARDIANS[b.unit] ? `<small>${esc(GUARDIANS[b.unit].name)}</small>` : ""}<small>${b.score !== null ? `${b.score} / ${b.max} · ${b.won ? "defeated" : "it got away this time"}` : b.open ? "Waiting for you now" : "No result yet"}</small></div><span class="mark">${b.won ? "✓" : ""}</span></article>`).join("") || `<p>No tests yet.</p>`}</section></div>`;
}
const buyBtn = (key, h) => `<small>${levelFor(key) > h.level ? `Opens at level ${levelFor(key)}` : priceOf(key) > h.gold ? `${priceOf(key) - h.gold} more gold needed` : "You can buy it now"}</small>
  <button type="button" class="gbtn" data-hero="buy" data-id="${key}" ${canBuy(h, key) ? "" : "disabled"}>Buy · ${COIN}${priceOf(key)}</button>`;
function shopPage(h, slot = "head") {
  return `<section class="parchment"><div class="hline"><h2>Equipment</h2><b>${COIN}${h.gold} gold</b></div><p>Reach the level of a thing, then buy it. You get 1 gold for every 2 XP, and some talents bring more. The gold is not enough for everything, so choose what you really want.</p>
    <div class="htabs small">${Object.entries(SLOTS).map(([k, n]) => `<button type="button" class="${slot === k ? "on" : ""}" data-hero="shop" data-id="${k}">${n}</button>`).join("")}</div>
    <div class="market">${ITEMS.filter((o) => o.slot === slot).sort((a, b) => a.level - b.level).map((o) => {
      const own = h.owns(o.key), worn = h.gear[o.slot] === o.j;
      return `<article class="${own ? "" : "unowned"}"><span class="socket q${o.rank}">${art(o, h)}</span><strong>${esc(itemName(o, h))}</strong><small>${TIERS[o.rank]} · ${bonusText(o)}${o.slot === "friend" ? `<br>${grown(o, h) ? "Fully grown" : `Grows up at level ${petGrows(o)}`}` : ""}</small>
        ${own ? `<button type="button" class="gbtn ${worn ? "" : "gold"}" data-hero="wear" data-id="${o.key}" ${worn && o.slot === "scene" ? "disabled" : ""}>${o.slot === "scene" ? (worn ? "You are here" : "Go there") : worn ? "Take off" : "Put on"}</button>` : buyBtn(o.key, h)}</article>`;
    }).join("")}</div></section>`;
}
function mountsPage(h) {
  return `<section class="parchment"><div class="hline"><h2>Elven stables</h2><b>${COIN}${h.gold} gold</b></div>
    <p>Mounts love stories. Win their trust with completed episodes and films in Watch &amp; Talk (you have <b>${h.episodes}</b>), or reach the level and buy one.</p>
    <div class="mountGrid">${MOUNTS.map((m) => {
      const own = h.owns(m.key), on = h.mount?.key === m.key;
      return `<article class="steedCard ${own ? "" : "unowned"} ${on ? "saddled" : ""}"><div class="meadow" style="background-image:linear-gradient(#05102a52,#00112526 65%,#0b192c),url(${url("scene-dawn-valley")})">${creature(m.sheet, m.cell)}</div><h3>${esc(m.name)}</h3>
        ${own ? `<small>${on ? "Travels with you" : "Waiting in the stables"}</small><button type="button" class="gbtn ${on ? "" : "gold"}" data-hero="ride" data-id="${m.key}">${on ? "Leave in the stables" : "Ride"}</button>`
          : `<small>${h.episodes} of ${plural(m.episodes, "episode")}</small>${bar(h.episodes, m.episodes)}${buyBtn(m.key, h)}`}</article>`;
    }).join("")}</div></section>`;
}
function treasuryPage(h) {
  const finds = [...h.chapters.map((c) => ({ relic: c.relic, from: c.title, done: c.done })), ...h.quests.map((q) => ({ relic: Number(q.relic) || 0, from: q.title, done: q.done }))];
  return `<section class="parchment"><h2>Attic treasury</h2><p>Each completed chapter and each quest from your teacher leaves a find here. ${finds.filter((f) => f.done).length} of ${finds.length} found.</p>
    <div class="market">${finds.map((f) => `<article class="${f.done ? "" : "unowned"}"><span class="socket q${f.done ? 2 : 0}">${relic(f.relic)}</span><strong>${f.done ? esc(RELICS[f.relic]) : "Not found yet"}</strong><small>${esc(f.from)}</small></article>`).join("")}</div></section>`;
}
function portraitsPage(h) {
  return `<section class="parchment"><h2>Portraits</h2><p>The portrait is shown next to your name in the menu.</p><div class="faces">${HEROES[h.hero].names.map((n, i) => {
    const own = PORTRAIT_LEVELS[i] <= h.level;
    return `<button type="button" class="face ${own ? "" : "unowned"} ${h.portrait === i ? "on" : ""}" ${own ? "" : "disabled"} data-hero="portrait" data-id="${i}">${portrait(h.hero, i)}<strong>${n}</strong><small>${h.portrait === i ? "Chosen" : own ? "Choose" : `Level ${PORTRAIT_LEVELS[i]}`}</small></button>`;
  }).join("")}</div></section>`;
}
export function heroPageHTML(h, tab, ui, name) {
  const page = { character: () => characterPage(h, name, ui.slot), map: () => mapPage(h), talents: () => talentsPage(h, ui.focus), quests: () => questsPage(h), shop: () => shopPage(h, ui.shop), mounts: () => mountsPage(h), treasury: () => treasuryPage(h), portraits: () => portraitsPage(h) }[tab];
  return `<div class="hero-app"><nav class="htabs" aria-label="My Hero">${Object.entries(HERO_TABS).map(([k, n]) => `<a class="${k === tab ? "on" : ""}" href="#hero/${k}" ${k === tab ? `aria-current="page"` : ""}>${n}${k === "talents" && h.points ? `<b class="dot">${h.points}</b>` : ""}</a>`).join("")}</nav>${page()}</div>`;
}
// the chip in the top bar: always in sight while the student works
export function heroChip(h) {
  return `<span class="chip-face">${portrait(h.hero, h.portrait)}</span><span><b>Level ${h.level}</b>${bar(h.into, h.need, `Experience: ${h.into} of ${h.need}`)}</span>${h.points ? `<i class="chip-dot" title="${plural(h.points, "free talent point")}"></i>` : ""}`;
}
// the talent of a section: an icon in the menu, a line with the progress under the title of the page
export function skillIcon(id) {
  const s = SCHOOLS.find((x) => x.id === id);
  return `<span class="skill-ic" title="${esc(s.name)}: ${esc(s.skill.toLowerCase())}">${talentIcon(s.icon)}</span>`;
}
const GOAL_WORDS = { phrases: "phrases", forms: "word building", tenses: "tenses", patterns: "structures", detail: "reading", story: "stories and recordings" };
export function skillLine(h, ids, href = "#hero/talents") {
  return ids.map((id) => {
    const t = TALENTS.find((x) => x.key === SCHOOLS.find((s) => s.id === id).nodes[0].key), s = talentState(h, t), next = `${t.name} ${ROMAN[s.rank + 1]}`;
    return `<a class="skill-chip" href="${href}" title="${esc(t.what)}">${skillIcon(id)}<span><b>${esc(t.name)}</b><small>${s.full ? "mastered" : s.can ? `${next} is open: learn it` : s.open ? `${next} is open` : `${s.value} / ${s.goal} to ${next}`}</small></span></a>`;
  }).join("");
}
// above an exercise: the talent it develops, the experience and the homework date
export function goalLine(e, { max, earned = null, homework = "", xp = true }) {
  const s = SCHOOLS.find((x) => x.id === e.s), i = { phrases: 1, forms: 2, tenses: 1, patterns: 2, detail: 1, story: 2 }[e.b] || 0, about = GOAL_WORDS[e.b] || s.skill.toLowerCase();
  const gain = earned !== null ? `<b class="got">+${earned} XP</b>` : `up to ${max} XP`;
  return `<span class="goal-skill" title="${esc(s.nodes[i].name)}">${talentIcon(s.nodes[i].icon)}<b>${esc(s.nodes[i].name)}</b> ${esc(about)}</span>${xp ? `<span>${gain}</span>` : ""}${homework ? `<span class="goal-home">Homework set ${esc(homework)}</span>` : ""}`;
}
// the small card in the sidebar
export function heroMini(h, on) {
  return `<a class="hero-mini ${on ? "on" : ""}" href="#hero/character">${portrait(h.hero, h.portrait)}<span><b>Level ${h.level}</b><small>${COIN}${h.gold} gold${h.points ? ` · ${plural(h.points, "talent point")}` : ""}</small>${bar(h.into, h.need, "Experience")}</span></a>`;
}
