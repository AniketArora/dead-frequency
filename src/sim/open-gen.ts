import { mulberry32 } from "../math";
import type { Block } from "./yard";
import type { Trail } from "./trails";
import { trailGap } from "./yard-gen";

/**
 * Dust Relay and Fog Cemetery, laid out from a seed: the tracks out of the pad, the cover between them,
 * the landmarks to steer by and the fixed finds. Seed 0 is never generated; it stands for the authored maps.
 */
export type OpenPlan = {
  map: "dune" | "fog";
  seed: number;
  blocks: Block[];
  trails: Trail[];
  /** Dust Relay: bandit, statue, grave, Steve. Fog Cemetery: crypt, old mask, Steve. */
  spots: [number, number][];
  /** Models placed over a block: the aqueduct and water tower in the desert, the crypt door in the cemetery. */
  models: { name: string; x: number; z: number; height: number; yaw: number }[];
};

const RIM = 132;
type P = { x: number; z: number };

function gap(a: Block, b: Block) {
  const dx = Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2);
  const dz = Math.max(0, Math.abs(a.z - b.z) - (a.depth + b.depth) / 2);
  return Math.hypot(dx, dz);
}
const point = (x: number, z: number): Block => ({ x, z, width: 0, depth: 0, kind: "prop" });

function setup(seed: number, salt: number) {
  const random = mulberry32(Math.imul(seed | 0, 2246822519) ^ salt);
  const between = (a: number, b: number) => a + random() * (b - a);
  const blocks: Block[] = [];
  const trails: Trail[] = [];
  const keep: P[] = [{ x: 0, z: 0 }];
  /** Whether footprints stand inside the disk, off the trails and `spacing` clear of the rest. */
  const clear = (parts: Block[], spacing: number, trail = 1) => parts.every(b => {
    const reach = Math.max(b.width, b.depth) / 2;
    if (Math.hypot(b.x, b.z) + reach > RIM || Math.hypot(b.x, b.z) - reach < 13) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (trailGap(trails, b.x + i * b.width / 2, b.z + j * b.depth / 2) < trail) return false;
    }
    if (keep.some(p => gap(b, point(p.x, p.z)) < 4)) return false;
    return blocks.every(o => gap(b, o) >= spacing);
  });
  const ring = (min: number, max: number) => {
    const a = random() * Math.PI * 2, r = between(min, max);
    return { x: Math.round(Math.cos(a) * r * 2) / 2, z: Math.round(Math.sin(a) * r * 2) / 2 };
  };
  /** Tracks out from the pad, and wobbling loops round it. */
  const roads = (spokes: number, half: number, loops: number[], loopHalf: number, reach: number) => {
    const turn = random() * Math.PI * 2;
    for (let i = 0; i < spokes; i++) {
      const a = turn + (i + between(-.2, .2)) * Math.PI * 2 / spokes, pts: [number, number][] = [[0, 0]];
      const bend = between(-.25, .25);
      for (let r = 14; r <= reach; r += between(16, 24)) {
        const w = a + bend * Math.sin(r / 40) + between(-.04, .04);
        pts.push([Math.cos(w) * r, Math.sin(w) * r]);
      }
      pts.push([Math.cos(a + bend) * (reach + 7), Math.sin(a + bend) * (reach + 7)]);
      trails.push({ half, points: pts });
    }
    for (const radius of loops) {
      const pts: [number, number][] = [], phase = random() * 6, lobes = 2 + Math.floor(random() * 3);
      for (let k = 0; k <= 24; k++) {
        const a = k / 24 * Math.PI * 2, r = radius * (1 + .12 * Math.sin(a * lobes + phase));
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      trails.push({ half: loopHalf, points: pts });
    }
  };
  const scatter = (n: number, tries: number, make: () => Block[], spacing: number, trail = 1) => {
    for (let t = 0, made = 0; made < n && t < tries; t++) {
      const parts = make();
      if (!clear(parts, spacing, trail)) continue;
      blocks.push(...parts);
      made++;
    }
  };
  /** A point that is open ground, for a find or a door. */
  const spot = (min: number, max: number, room: number): [number, number] => {
    for (let t = 0; t < 3000; t++) {
      const { x, z } = ring(min, max);
      if (trailGap(trails, x, z) < .5 || blocks.some(b => gap(b, point(x, z)) < room)) continue;
      if (keep.some(p => Math.hypot(p.x - x, p.z - z) < 10)) continue;
      keep.push({ x, z });
      return [x, z];
    }
    return [10, 10];
  };
  return { random, between, blocks, trails, keep, clear, ring, roads, scatter, spot };
}

export function generateDune(seed: number): OpenPlan {
  const { random, between, blocks, trails, keep, clear, ring, roads, scatter, spot } = setup(seed, 0xd057);
  roads(3 + Math.floor(random() * 2), 2.4, [between(58, 74)], 1.9, RIM);
  const models: OpenPlan["models"] = [];
  type Kit = (x: number, z: number) => Block[];
  const kits: Kit[] = [
    // A transport that came down short of the strip.
    (x, z) => [{ x, z, width: 18, depth: 4.4, kind: "hull" }, { x: x - 4, z: z + 10, width: 6, depth: 13, kind: "wing" }, { x: x + 4, z: z - 12, width: 5, depth: 11, kind: "wing" }],
    // A convoy that burned on the supply track.
    (x, z) => [{ x, z, width: 6.4, depth: 2.7, kind: "truck" }, { x: x - 12, z: z - 18, width: 6.4, depth: 2.7, kind: "truck" }, { x: x + 16, z: z + 1, width: 6.4, depth: 2.7, kind: "truck" }],
    // The fuel it was bringing.
    (x, z) => [{ x, z, width: 6.4, depth: 6.4, kind: "tank" }, { x, z: z - 10, width: 6.4, depth: 6.4, kind: "tank" }, { x: x + 10, z: z - 5, width: 6.4, depth: 6.4, kind: "tank" }, { x: x + 9, z: z + 9, width: 2.7, depth: 6.4, kind: "truck" }, { x: x - 9, z: z + 6, width: 3, depth: 2.4, kind: "crates" }],
    // The relay dishes.
    (x, z) => [{ x, z, width: 6.4, depth: 6.4, kind: "dish" }, { x: x + 56 > RIM ? x - 50 : x + 50, z, width: 6.4, depth: 6.4, kind: "dish" }, { x: x + 8, z: z - 5, width: 3, depth: 2.4, kind: "crates" }],
    // The drill tower and its camp.
    (x, z) => [{ x, z, width: 5, depth: 5, kind: "derrick" }, { x: x + 60 > RIM ? x - 12 : x + 12, z: z - 4, width: 7, depth: 4.4, kind: "tent" }, { x: x + 3, z: z + 9, width: 3, depth: 2.4, kind: "crates" }, { x: x - 9, z: z - 6, width: 4.4, depth: 7, kind: "tent" }],
    // A mud-brick hamlet round its well.
    (x, z) => [{ x, z: z + 8.5, width: 14, depth: 1.2, kind: "adobe" }, { x: x - 7, z, width: 1.2, depth: 13, kind: "adobe" }, { x: x + 7.5, z: z + 1, width: 1.2, depth: 9, kind: "adobe" }, { x, z: z - 8.5, width: 9, depth: 1.2, kind: "adobe" }, { x, z, width: 2.4, depth: 2.4, kind: "well" }],
  ];
  const sites: P[] = [];
  for (const kit of kits) {
    for (let t = 0; t < 400; t++) {
      const { x, z } = ring(44, 120);
      if (sites.some(s => Math.hypot(s.x - x, s.z - z) < 38)) continue;
      const parts = kit(x, z);
      // The dishes stand apart; only keep the second one if it fits.
      if (!clear(parts.slice(0, 1), 3, 3)) continue;
      const fit = parts.filter((p, i) => !i || clear([p], 3, 2));
      blocks.push(...fit);
      sites.push({ x, z });
      keep.push({ x, z });
      break;
    }
  }
  // The aqueduct's two piers, and the water tower.
  for (let t = 0; t < 400; t++) {
    const { x, z } = ring(18, 60), along = random() < .5;
    const piers: Block[] = [-3.5, 3.5].map(o => ({ x: along ? x + o : x, z: along ? z : z + o, width: along ? 1.7 : 2, depth: along ? 2 : 1.7, kind: "arch" }));
    if (!clear(piers, 3, 1.5)) continue;
    blocks.push(...piers);
    models.push({ name: "dune_aqueduct", x, z, height: 4.7, yaw: along ? 0 : Math.PI / 2 });
    break;
  }
  for (let t = 0; t < 400; t++) {
    const { x, z } = ring(18, 70), tower: Block = { x, z, width: 3.4, depth: 3.4, kind: "prop" };
    if (!clear([tower], 3, 2)) continue;
    blocks.push(tower);
    models.push({ name: "watertower", x, z, height: 9.2, yaw: 0 });
    break;
  }
  // Sandbag lane walls with five to seven metre gaps, near the pad and out on the rows.
  scatter(18 + Math.floor(random() * 10), 1200, () => {
    const { x, z } = ring(15, 118), long = Math.round(between(9, 14)), radial = random() < .5;
    const a = Math.atan2(z, x), alongX = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? radial : !radial;
    return [{ x, z, width: alongX ? long : 1.2, depth: alongX ? 1.2 : long, kind: "sandbag" }];
  }, 5, 1.2);
  scatter(6, 300, () => {
    const { x, z } = ring(40, 125);
    return [{ x, z, width: 7, depth: 4.4, kind: "tent" }, { x: x + 6, z: z + 5, width: 3, depth: 2.4, kind: "crates" }];
  }, 4, 2);
  scatter(3, 200, () => {
    const { x, z } = ring(30, 120), along = random() < .5;
    return [{ x, z, width: along ? 6.4 : 2.7, depth: along ? 2.7 : 6.4, kind: "truck" }];
  }, 4, 2);
  scatter(24, 600, () => { const { x, z } = ring(14, 128); return [{ x, z, width: 1.4, depth: 1.4, kind: "cactus" }]; }, 3, .5);
  scatter(14, 600, () => { const { x, z } = ring(14, 128); return [{ x, z, width: 2.6, depth: 2.6, kind: "stone" }]; }, 3, .5);
  const spots = [spot(14, 60, 2.2), spot(18, 80, 2.2), spot(20, 90, 2.2), spot(30, 110, 2.2)];
  return { map: "dune", seed, blocks, trails, spots, models };
}

export function generateFog(seed: number): OpenPlan {
  const { random, between, blocks, trails, keep, clear, ring, roads, scatter, spot } = setup(seed, 0xf06);
  roads(3 + Math.floor(random() * 3), 2.5, [between(46, 56), between(76, 90)], 1.6, RIM);
  const models: OpenPlan["models"] = [];
  // The crypt: its door faces the pad, and the way in stays open.
  let crypt: [number, number] = [8, -6];
  for (let t = 0; t < 600; t++) {
    const { x, z } = ring(10, 34), a = Math.atan2(z, x);
    const facade: Block = { x: x + Math.cos(a) * 3, z: z + Math.sin(a) * 3, width: Math.abs(Math.cos(a)) > .7 ? 1.4 : 5.2, depth: Math.abs(Math.cos(a)) > .7 ? 5.2 : 1.4, kind: "prop" };
    if (!clear([facade], 3, 1) || trailGap(trails, x, z) < .2) continue;
    blocks.push(facade);
    crypt = [x, z];
    keep.push({ x, z });
    models.push({ name: "fog_cryptdoor", x: facade.x, z: facade.z, height: 4, yaw: -a - Math.PI / 2 + .6 });
    break;
  }
  // Iron-fenced plots, each with a gate where a path runs through it and another besides.
  const plots = 5 + Math.floor(random() * 4);
  for (let t = 0, made = 0; made < plots && t < 800; t++) {
    const hw = Math.round(between(10, 22)), hd = Math.round(between(10, 22));
    const { x, z } = ring(30, 112);
    if (Math.hypot(Math.abs(x) + hw, Math.abs(z) + hd) > RIM - 2) continue;
    const frame: Block = { x, z, width: hw * 2 + 2, depth: hd * 2 + 2, kind: "prop" };
    if (blocks.some(o => gap(frame, o) < 4) || keep.some(p => Math.abs(p.x - x) < hw + 5 && Math.abs(p.z - z) < hd + 5)) continue;
    const fence: Block[] = [];
    const sides = [
      { alongX: true, fixed: z + hd, from: x - hw, to: x + hw }, { alongX: true, fixed: z - hd, from: x - hw, to: x + hw },
      { alongX: false, fixed: x + hw, from: z - hd + .4, to: z + hd - .4 }, { alongX: false, fixed: x - hw, from: z - hd + .4, to: z + hd - .4 },
    ];
    const gateSide = Math.floor(random() * 4);
    sides.forEach((s, k) => {
      const cells: boolean[] = [];
      for (let u = s.from; u <= s.to + 1e-6; u += .5) cells.push(trailGap(trails, s.alongX ? u : s.fixed, s.alongX ? s.fixed : u) < 1);
      if (k === gateSide || random() < .3) {
        const at = Math.floor(cells.length / 2 - 8 + between(-4, 4));
        for (let i = Math.max(0, at); i < Math.min(cells.length, at + 16); i++) cells[i] = true;
      }
      let start = -1;
      for (let i = 0; i <= cells.length; i++) {
        const solid = i < cells.length && !cells[i];
        if (solid && start < 0) start = i;
        if (!solid && start >= 0) {
          const a = s.from + start * .5, b = s.from + (i - 1) * .5, length = b - a + .5, mid = (a + b) / 2;
          if (length >= 2) fence.push(s.alongX ? { x: mid, z: s.fixed, width: length, depth: .8, kind: "fence" } : { x: s.fixed, z: mid, width: .8, depth: length, kind: "fence" });
          start = -1;
        }
      }
    });
    blocks.push(...fence);
    made++;
    // Rows of graves inside, clear of the fence and the path.
    for (let row = -hd + 4; row <= hd - 4; row += between(5, 7)) for (let col = -hw + 4; col <= hw - 4; col += between(5.5, 8)) {
      if (random() < .35) continue;
      const g: Block = random() < .25 ? { x: x + col, z: z + row, width: 1.7, depth: 2.9, kind: "slab" } : { x: x + col, z: z + row, width: 3.4, depth: 2.8, kind: "grave" };
      if (clear([g], 2.2, 1)) blocks.push(g);
    }
  }
  // Family vaults, the roofless chapel, and an ossuary court round its well.
  scatter(10 + Math.floor(random() * 5), 800, () => {
    const { x, z } = ring(18, 124), turned = random() < .5;
    return [{ x, z, width: turned ? 5.4 : 4.6, depth: turned ? 4.6 : 5.4, kind: "tomb" }];
  }, 4, 1.5);
  scatter(1, 400, () => {
    const { x, z } = ring(70, 118);
    return [{ x: x - 5, z, width: 1, depth: 15, kind: "nave" }, { x: x + 5, z, width: 1, depth: 15, kind: "nave" }, { x, z: z + 8, width: 11, depth: 1, kind: "nave" }, { x, z: z + 3, width: 1.7, depth: 2.9, kind: "slab" }];
  }, 4, 2);
  scatter(1, 400, () => {
    const { x, z } = ring(60, 120);
    return [{ x: x - 8, z, width: 4.6, depth: 5.4, kind: "tomb" }, { x: x + 8, z, width: 4.6, depth: 5.4, kind: "tomb" }, { x, z: z + 6, width: 2.4, depth: 2.4, kind: "well" }];
  }, 4, 2);
  scatter(1, 300, () => { const { x, z } = ring(40, 120); return [{ x, z, width: 2.4, depth: 2.4, kind: "well" }]; }, 4, 2);
  // Stone mourners beside the avenues, dead pines and old oaks between the plots.
  for (const { points } of trails.filter(t => t.half > 2)) {
    for (const [px, pz] of points.slice(2, 4)) {
      const len = Math.hypot(px, pz) || 1, nx = -pz / len * 4.4, nz = px / len * 4.4;
      for (const s of [-1, 1]) {
        const a: Block = { x: px + nx * s, z: pz + nz * s, width: 1.5, depth: 1.5, kind: "angel" };
        if (clear([a], 2, .4)) blocks.push(a);
      }
    }
  }
  scatter(22, 800, () => { const { x, z } = ring(16, 128); return [{ x, z, width: 1.1, depth: 1.1, kind: "pine" }]; }, 3, .6);
  scatter(7, 500, () => { const { x, z } = ring(24, 126); return [{ x, z, width: 1.6, depth: 1.6, kind: "oak" }]; }, 4, 1);
  scatter(12, 500, () => { const { x, z } = ring(16, 128); return [{ x, z, width: 3.4, depth: 2.8, kind: "grave" }]; }, 2.6, 1);
  const spots: [number, number][] = [crypt, spot(14, 50, 2.2), spot(25, 110, 2.2)];
  return { map: "fog", seed, blocks, trails, spots, models };
}
