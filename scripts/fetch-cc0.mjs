import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public", "models");
const tex = path.join(out, "Textures");
fs.mkdirSync(tex, { recursive: true });

const files = [
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Characters_Matt.glb", "matt.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Characters_Lis.glb", "lis.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Characters_Sam.glb", "sam.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Characters_Shaun.glb", "shaun.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Zombie_Basic.glb", "zbasic.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Zombie_Chubby.glb", "zchubby.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Zombie_Arm.glb", "zarm.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Zombie_Ribcage.glb", "zribcage.glb"],
  ["https://raw.githubusercontent.com/mintdotgg/free-animated-3d-characters/main/characters/low-poly-soldier.glb", "trooper.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/ultimate-animated-characters/Soldier_Male.glb", "soldier.glb"],
  ["https://mint.gg/api/moving-packs/free/realistic-zombie-man", "zombie.glb"],
  ["https://pixor.art/library/files/wraith/pixor-library-wraith.glb", "ghost.glb"],
  ["https://pixor.art/library/files/mummy/pixor-library-mummy.glb", "mummy.glb"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/character-skeleton.glb", "skeleton.glb", "Textures/graveyard.png"],
  ["https://gobkit.com/freebies/animal007/Scorpion.glb", "scorpion.glb"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/character-zombie.glb", "crawler.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/ultimate-animated-characters/Knight_Male.glb", "boss.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Chest.glb", "chest.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Barrel.glb", "barrel.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Pallet.glb", "pallet.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/FireHydrant.glb", "hydrant.glb"],
  ["https://cdn.cinevva.com/assets/packs/quaternius/zombie-apocalypse-kit/Vehicle_Pickup.glb", "pickup.glb"],
  ["https://cdn.jsdelivr.net/gh/trebeljahr/quaternius-showcase@main/public/glb/survival_pack/GasCan.glb", "gascan.glb"],
  ["https://cdn.jsdelivr.net/gh/trebeljahr/quaternius-showcase@main/public/glb/survival_pack/Trashcan.glb", "trashcan.glb"],
  ["https://cdn.jsdelivr.net/gh/trebeljahr/quaternius-showcase@main/public/glb/street_pack/Streetlight_Single.glb", "streetlight.glb"],
  ["https://cdn.cinevva.com/assets/packs/kenney/survival-kit/box-large.glb", "crate.glb", "Textures/survival.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/brick-wall.glb", "wall.glb", "Textures/graveyard.png"],
  ["https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/main/public/glb/modular_medieval_buildings_pack/Watchtower.glb", "tower.glb"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/gravestone-cross.glb", "grave.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/pumpkin-carved.glb", "pumpkin.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/iron-fence.glb", "fence.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/rocks.glb", "rubble.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/crypt.glb", "shrine.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/lantern-candle.glb", "pot.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/survival-kit/structure.glb", "sandbag.glb", "Textures/survival.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/coffin.glb", "wreck.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/pine.glb", "pine.glb", "Textures/graveyard.png"],
  ["https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/main/public/glb/nature_pack/BirchTree_Dead_1.glb", "deadtree.glb"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-suburban/building-type-a.glb", "house_a.glb", "Textures/suburb.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-suburban/building-type-b.glb", "house_b.glb", "Textures/suburb.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-suburban/building-type-c.glb", "house_c.glb", "Textures/suburb.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-suburban/building-type-d.glb", "house_d.glb", "Textures/suburb.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-suburban/building-type-e.glb", "house_e.glb", "Textures/suburb.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-commercial/building-a.glb", "shop_a.glb", "Textures/commercial.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/car-kit/sedan.glb", "car_sedan.glb", "Textures/cars.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/car-kit/police.glb", "car_police.glb", "Textures/cars.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/car-kit/van.glb", "car_van.glb", "Textures/cars.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/car-kit/ambulance.glb", "car_ambulance.glb", "Textures/cars.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/car-kit/truck.glb", "car_truck.glb", "Textures/cars.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-roads/construction-barrier.glb", "barrier.glb", "Textures/roads.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-roads/construction-cone.glb", "cone.glb", "Textures/roads.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/crypt-large.glb", "crypt.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/pine-crooked.glb", "pine2.glb", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/graveyard-kit/Textures/colormap.png", "Textures/graveyard.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/survival-kit/Textures/colormap.png", "Textures/survival.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/car-kit/Textures/colormap.png", "Textures/cars.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-suburban/Textures/colormap.png", "Textures/suburb.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-roads/Textures/colormap.png", "Textures/roads.png"],
  ["https://cdn.cinevva.com/assets/packs/kenney/city-kit-commercial/Textures/colormap.png", "Textures/commercial.png"],
  ["https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_mud_leaves_01/brown_mud_leaves_01_diff_1k.jpg", "../textures/yard.jpg"],
  ["https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sand_01/sand_01_diff_1k.jpg", "../textures/dune.jpg"],
  ["https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gravel_concrete/gravel_concrete_diff_1k.jpg", "../textures/fog.jpg"],
  ["https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_02/asphalt_02_diff_1k.jpg", "../textures/asphalt.jpg"],
];

function rewriteUri(buf, uri) {
  const data = Buffer.from(buf);
  const length = data.readUInt32LE(8);
  let off = 12;
  const chunks = [];
  while (off < length) {
    const clen = data.readUInt32LE(off);
    const ctype = data.subarray(off + 4, off + 8).toString("ascii");
    chunks.push([ctype, data.subarray(off + 8, off + 8 + clen)]);
    off += 8 + clen;
  }
  const json = JSON.parse(chunks[0][1].toString("utf8"));
  for (const image of json.images ?? []) {
    if (image.uri === "Textures/colormap.png") image.uri = uri;
  }
  let raw = Buffer.from(JSON.stringify(json));
  const pad = (4 - (raw.length % 4)) % 4;
  raw = Buffer.concat([raw, Buffer.alloc(pad, 0x20)]);
  chunks[0][1] = raw;
  const parts = [Buffer.alloc(12)];
  parts[0].write("glTF", 0);
  parts[0].writeUInt32LE(2, 4);
  for (const [ctype, chunk] of chunks) {
    const cpad = (4 - (chunk.length % 4)) % 4;
    const fill = ctype.startsWith("BIN") ? 0 : 0x20;
    const padded = cpad ? Buffer.concat([chunk, Buffer.alloc(cpad, fill)]) : chunk;
    const head = Buffer.alloc(8);
    head.writeUInt32LE(padded.length, 0);
    head.write(ctype, 4);
    parts.push(head, padded);
  }
  const body = Buffer.concat(parts.slice(1));
  parts[0].writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([parts[0], body]);
}

for (const [url, name, uri] of files) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  let buf = Buffer.from(await res.arrayBuffer());
  if (uri) buf = rewriteUri(buf, uri);
  const dest = path.join(out, name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  console.log(name, buf.length);
}
