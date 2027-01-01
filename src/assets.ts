import { HATS, SKINS } from "./data/cosmetics.ts";
import type { MapId } from "./data/maps";

/** Drawn on every map: the operator and all bosses, the common dead, and the relays. */
export const CORE = ["trooper", "zombie", "relay"];

/** Photoscanned CC0 clutter from Poly Haven for Station 07, made by scripts/polyhaven-props.py. */
export const YARD_PROPS = ["drum_hazard", "drum_blue", "crate_military", "jerrycan", "generator", "propane", "barrier_concrete", "tyre", "floodlight", "ammo_box", "trashbag"].map(name => `ph/${name}`);

/** Scanned CC0 Poly Haven ground sets for Station 07, packed by scripts/ground-pbr.sh. */
export const GROUND_SCANS = ["asphalt-albedo", "asphalt-relief", "potholes-albedo", "potholes-relief", "slab-albedo", "slab-relief"];

/** What each map adds. Nothing outside these lists is ever downloaded, or copied into a build. */
export const KIT: Record<MapId, { models: string[]; ground: string[] }> = {
  yard: {
    models: ["zribcage", "ghost", "yard_barricade", "crate", "barrel", ...YARD_PROPS.flatMap(name => [name, `${name}-far`])],
    ground: ["asphalt", "yard", "ivy", ...GROUND_SCANS],
  },
  dune: {
    models: ["mummy", "scorpion", "ghost", "dune_sandbag", "dune_barrier", "dune_cactus", "dune_aqueduct", "rubble", "watertower"],
    ground: ["dune"],
  },
  fog: {
    models: ["ghost", "fog_fence", "fog_gravecluster", "fog_deadpine", "fog_cryptdoor", "rubble"],
    ground: ["fog", "yard"],
  },
};

/** Bodies each map builds for itself out of what is already loaded. */
export const VARIANTS: Record<MapId, string[]> = { yard: ["riot"], dune: ["cactus", "bones", "roller"], fog: ["bones"] };

/** Models that go through `bun run optimize`. The rest are small enough to ship as they are. */
const PACKED = new Set(["trooper", "zombie", "zribcage", "scorpion", "relay"]);

export const modelFile = (name: string) =>
  `/models/${PACKED.has(name) || /^(yard|dune|fog)_/.test(name) ? "runtime/" : ""}${name}.glb`;
export const compressedGround = (name: string) => name !== "ivy" && !GROUND_SCANS.includes(name);
export const groundFile = (name: string) => `/textures/runtime/${name}.webp`;
/** A shorter triangle list for walkers in the distance. */
export const DISTANT_WALKER = "/models/runtime/zombie-lod.bin";

/** A picture for the menus: a uniform by its id, or a hat as `hat-id` alone and `worn-id` on a head. */
export const portraitFile = (name: string) => `/portraits/${name}.webp`;
const PORTRAITS = [...SKINS.flatMap(({ id }) => [id, "bare-"+id]), ...HATS.flatMap(({ id }) => [`hat-${id}`, `worn-${id}`])];

export const TITLE_ART = "/transmission.webp";
export const THEME = "/dead-frequency.mp3";

/** Every file a build needs, including the pictures some models keep beside them. `read` returns a file's bytes. */
export function shipped(read: (file: string) => Uint8Array): Set<string> {
  const kits = Object.values(KIT);
  const models = [...CORE, ...kits.flatMap((kit) => kit.models)].map(modelFile);
  const pictures = models.flatMap((file) => {
    const glb = read(file), size = new DataView(glb.buffer, glb.byteOffset).getUint32(12, true);
    const { images = [] } = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + size))) as { images?: { uri?: string }[] };
    return images.flatMap(({ uri }) => (uri ? [`/models/${uri}`] : []));
  });
  const ground = kits.flatMap((kit) => kit.ground).map(groundFile);
  return new Set([TITLE_ART, THEME, DISTANT_WALKER, ...models, ...pictures, ...ground, ...kits.flatMap(kit => kit.ground).filter(compressedGround).map(name => groundFile(name).replace(".webp", ".ktx2")), ...PORTRAITS.map(portraitFile)]);
}

/** The clip each kind of body walks with. */
export const GAITS: Record<string, string> = {
  zombie: "zombie-walk", ghost: "Float", zribcage: "Crawl", scorpion: "walk", mummy: "Walk",
};

const BODIES: Record<string, string[]> = {
  ghost: ["ghost", "head", "greater", "purple", "red", "ghostham", "wisp"],
  scorpion: ["scorpion", "midsorp", "scorp"],
  zribcage: ["crawler"],
  mummy: ["mummy", "wraparmor", "mummyTank", "ancient"],
  bones: ["bonewalker", "dustbone", "plated", "calcium"],
  roller: ["tumble"],
};
const BODY = new Map(Object.entries(BODIES).flatMap(([body, kinds]) => kinds.map((kind) => [kind, body])));
const RIOT = new Set(["tank", "plated", "brute"]);

/** The animated body an enemy wears. */
export function bodyOf(kind: string, map: MapId): string {
  if (map === "yard" && RIOT.has(kind)) return "riot";
  // Station 07 has no graves. Its bonewalkers are suited lab crew on the shared walker body.
  if (map === "yard" && kind === "bonewalker") return "zombie";
  if (map === "dune" && kind === "spitter") return "cactus";
  return BODY.get(kind) ?? "zombie";
}
export const isGhost = (kind: string) => BODY.get(kind) === "ghost";

/** Many kinds share a body, so the tougher ones stand larger. */
const BULK: Record<string, number> = {
  shambler: 1.16, bloater: 1.28, brute: 1.32, tank: 1.32, mummyTank: 1.32, ancient: 1.22, midsorp: 1.16, greater: 1.12, purple: 1.22, red: 1.36,
};
export const bulkOf = (kind: string) => BULK[kind] ?? 1;

/** The light around each wraith, which tells the harmless from the deadly. Kept low, so the robe itself stays dark. */
const WRAITHS: Record<string, number> = { greater: 0x5c6670, purple: 0x8a30d0, red: 0xd01018 };
export const wraithLight = (kind: string) => WRAITHS[kind] ?? 0x2d7284;
