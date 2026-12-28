import { CHARACTERS } from "../src/data/characters.ts";
import { CHALLENGES } from "../src/data/challenges.ts";
import { HATS, SKIN_QUESTS } from "../src/data/cosmetics.ts";
import { ITEMS } from "../src/data/items.ts";
import { MAPS } from "../src/data/maps.ts";
import { QUESTS } from "../src/data/quests.ts";
import { TOMES } from "../src/data/tomes.ts";
import { WEAPONS } from "../src/data/weapons.ts";
import { chestPrice, OFFER_MULT } from "../src/math.ts";
import fs from "node:fs";

const src = ["src/sim/game.ts", "src/save.ts", "src/main.ts"]
  .map((p) => fs.readFileSync(p, "utf8"))
  .join("\n");

const issues = [];
const need = (ok, msg) => {
  if (!ok) issues.push(msg);
};

need(WEAPONS.length === 31, `weapons ${WEAPONS.length}`);
need(TOMES.length === 23, `tomes ${TOMES.length}`);
need(ITEMS.length === 85, `items ${ITEMS.length}`);
need(CHARACTERS.length === 21, `chars ${CHARACTERS.length}`);
need(CHALLENGES.length === 55, `challenges ${CHALLENGES.length}`);
need(QUESTS.length === 117, `quests ${QUESTS.length}`);
need(HATS.length === 22, `hats ${HATS.length}`);
need(SKIN_QUESTS.length === 112, `skins ${SKIN_QUESTS.length}`);

const tomePerLevel = (id) => TOMES.find((t) => t.id === id)?.perLevel;
need(tomePerLevel("damage") === 0.08, `tome damage perLevel ${tomePerLevel("damage")}`);
need(tomePerLevel("cooldown") === 0.075, `tome cooldown perLevel ${tomePerLevel("cooldown")}`);
need(tomePerLevel("size") === 0.1, `tome size perLevel ${tomePerLevel("size")}`);

need(OFFER_MULT.common === 1, `OFFER_MULT common ${OFFER_MULT.common}`);
need(OFFER_MULT.uncommon === 1.2, `OFFER_MULT uncommon ${OFFER_MULT.uncommon}`);
need(OFFER_MULT.rare === 1.4, `OFFER_MULT rare ${OFFER_MULT.rare}`);
need(OFFER_MULT.epic === 1.6, `OFFER_MULT epic ${OFFER_MULT.epic}`);
need(OFFER_MULT.legendary === 2, `OFFER_MULT legendary ${OFFER_MULT.legendary}`);

for (const id of ["yard", "dune", "fog"]) {
  const map = MAPS.find((m) => m.id === id);
  if (!map) {
    need(false, `map missing ${id}`);
    continue;
  }
  if (!("stageBoss" in map) || map.stageBoss == null) {
    need(false, `stageBoss missing ${id}`);
  }
}

need(Math.round(chestPrice(0, 1)) === 30, `chestPrice(0,1) ${Math.round(chestPrice(0, 1))}`);
need(Math.round(chestPrice(11, 1)) === 952, `chestPrice(11,1) ${Math.round(chestPrice(11, 1))}`);

for (const q of QUESTS) {
  need(src.includes(`"${q.id}"`), `quest hook missing ${q.id}`);
}
for (const h of HATS) {
  need(src.includes(`"${h.id}"`) || src.includes(`hat:${h.id}`), `hat hook missing ${h.id}`);
}
for (const c of CHARACTERS) {
  if (c.verb !== "none") need(src.includes(`"${c.verb}"`) || src.includes(`verb === "${c.verb}"`), `verb missing ${c.id} ${c.verb}`);
}
for (const it of ITEMS) {
  if (it.special !== "none") {
    need(src.includes(`"${it.special}"`) || src.includes(`.${it.id}`) || src.includes(`items.${it.id}`), `item special unused ${it.id}`);
  }
}

if (issues.length) {
  console.error(issues.join("\n"));
  process.exit(1);
}
console.log("audit ok", {
  weapons: WEAPONS.length,
  tomes: TOMES.length,
  items: ITEMS.length,
  chars: CHARACTERS.length,
  challenges: CHALLENGES.length,
  quests: QUESTS.length,
  hats: HATS.length,
  skins: SKIN_QUESTS.length,
});
