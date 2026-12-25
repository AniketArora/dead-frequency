import { CHARACTERS } from "../src/data/characters.ts";
import { CHALLENGES } from "../src/data/challenges.ts";
import { HATS, SKIN_QUESTS } from "../src/data/cosmetics.ts";
import { ITEMS } from "../src/data/items.ts";
import { QUESTS } from "../src/data/quests.ts";
import { TOMES } from "../src/data/tomes.ts";
import { WEAPONS } from "../src/data/weapons.ts";
import fs from "node:fs";

const src = ["src/sim/game.ts", "src/save.ts", "src/main.ts"]
  .map((p) => fs.readFileSync(p, "utf8"))
  .join("\n");

const issues = [];
const need = (ok, msg) => {
  if (!ok) issues.push(msg);
};

need(WEAPONS.length === 30, `weapons ${WEAPONS.length}`);
need(TOMES.length === 23, `tomes ${TOMES.length}`);
need(ITEMS.length === 85, `items ${ITEMS.length}`);
need(CHARACTERS.length === 21, `chars ${CHARACTERS.length}`);
need(CHALLENGES.length === 55, `challenges ${CHALLENGES.length}`);
need(QUESTS.length === 117, `quests ${QUESTS.length}`);
need(HATS.length === 22, `hats ${HATS.length}`);
need(SKIN_QUESTS.length === 112, `skins ${SKIN_QUESTS.length}`);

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
