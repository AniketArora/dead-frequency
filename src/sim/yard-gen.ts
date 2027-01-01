import { mulberry32 } from "../math";
import type { Block } from "./yard";
import type { Trail } from "./trails";
import type { Device, Zip } from "./expedition";

/**
 * Station 07, laid out from a seed. Every Expedition stage builds a new one: the eight stations, the walled
 * compounds and the roads between them, the wrecks in the woods, the zip lines, the hills, and every relay,
 * secret and device. Dead Air, and runs saved before maps were generated, keep the authored Station 07.
 */

export type Site = { x: number; z: number; name: string; plant: "radar" | "silo" | "turbine"; color: string };
export type Rect = { x: number; z: number; hw: number; hd: number };
/** A broad swell lifts everything near it. A hill only rises where the ground is wild. */
export type Bump = { x: number; z: number; r: number; h: number };
export type Tree = { x: number; z: number; height: number };

export type YardPlan = {
  seed: number;
  blocks: Block[];
  stations: Site[];
  compounds: Rect[];
  /** Asphalt, four metres either side of the centreline. */
  roads: Trail[];
  /** Worn footpaths off the roads, to the wrecks and the relays in the woods. */
  paths: Trail[];
  swells: Bump[];
  hills: Bump[];
  pads: [number, number][];
  /** Disc, gold key, cage, present, language and Steve, in that order. */
  fixtures: [number, number][];
  armory: { x: number; z: number }[];
  zips: Zip[];
  devices: Device[];
  trees: Tree[];
  reactor: Block;
  /** Ground kept level: station pads, compounds, the reactor and the wreck sites. */
  flats: Rect[];
  /** How sharp the ridges in the woods run. */
  rugged: number;
  /** The radar the big dish stands on, if any radar survived the roads, and the cooling stacks that steam. */
  dish: { x: number; z: number } | null;
  stacks: { x: number; z: number }[];
  towers: { x: number; z: number }[];
};

const NAMES = [
  ["SATELLITE RIDGE", "#ffb347"], ["RESERVE", "#79c6db"], ["DYNAMO", "#ec7038"], ["COOLING PLANT", "#59e8c5"],
  ["GROUND ZERO", "#b0dfec"], ["EXHAUST", "#efb53d"], ["REFINERY", "#ff784a"], ["DEAD FOREST", "#8cdae3"],
] as const;

/** The playable disk, short of the final ring and the mountains behind it. */
const RIM = 163;
export const ROAD_HALF = 4;
const PATH_HALF = 1.65;

type P = { x: number; z: number };

function segmentDistance(x: number, z: number, a: readonly [number, number], b: readonly [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz || 1e-9;
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / len2));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** Distance from a point to the nearest centreline, less that trail's half width. */
export function trailGap(trails: Trail[], x: number, z: number) {
  let best = Infinity;
  for (const { half, points } of trails) for (let i = 1; i < points.length; i++) {
    best = Math.min(best, segmentDistance(x, z, points[i - 1], points[i]) - half);
  }
  return best;
}

/** Clear distance from a footprint to a trail's edge, for the axis-aligned roads and the bent paths alike. */
function rectTrailGap(b: { x: number; z: number; width: number; depth: number }, trails: Trail[]) {
  let best = Infinity;
  const w = b.width / 2, d = b.depth / 2;
  for (const { half, points } of trails) for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i];
    // Sample the segment finely enough that no footprint slips between two samples.
    const len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(len / 1.5));
    for (let k = 0; k <= steps; k++) {
      const x = ax + (bx - ax) * k / steps, z = az + (bz - az) * k / steps;
      const dx = Math.max(0, Math.abs(x - b.x) - w), dz = Math.max(0, Math.abs(z - b.z) - d);
      best = Math.min(best, Math.hypot(dx, dz) - half);
    }
  }
  return best;
}

function gap(a: Block, b: Block) {
  const dx = Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2);
  const dz = Math.max(0, Math.abs(a.z - b.z) - (a.depth + b.depth) / 2);
  return Math.hypot(dx, dz);
}

function rectGap(a: Rect, b: Rect) {
  const dx = Math.max(0, Math.abs(a.x - b.x) - a.hw - b.hw);
  const dz = Math.max(0, Math.abs(a.z - b.z) - a.hd - b.hd);
  return Math.hypot(dx, dz);
}

function inRect(r: Rect, x: number, z: number, margin = 0) {
  return Math.abs(x - r.x) < r.hw + margin && Math.abs(z - r.z) < r.hd + margin;
}

export function generateYard(seed: number): YardPlan {
  const random = mulberry32(Math.imul(seed | 0, 2246822519) ^ 0x51a7e07);
  const between = (a: number, b: number) => a + random() * (b - a);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const blocks: Block[] = [];

  // Stations: spread round the outer woods, each on its own flat pad.
  const stations: Site[] = [];
  const stationPads: Rect[] = [];
  // Which station stands where changes too.
  const order = NAMES.map(n => ({ n, k: random() })).sort((a, b) => a.k - b.k).map(r => r.n);
  for (let spacing = 50; stations.length < 8 && spacing > 20; spacing -= 4) {
    for (let tries = 0; tries < 400 && stations.length < 8; tries++) {
      const a = random() * Math.PI * 2, r = between(66, 146);
      const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
      const pad = { x, z, hw: 23, hd: 17 };
      if (Math.hypot(x, z) + 28 > RIM) continue;
      if (stationPads.some(p => Math.hypot(p.x - x, p.z - z) < spacing)) continue;
      const [name, color] = order[stations.length];
      const plant = name === "COOLING PLANT" ? "silo" : pick(["radar", "silo", "turbine"] as const);
      stations.push({ x, z, name, plant, color });
      stationPads.push(pad);
    }
  }

  // Walled compounds between the helipad and the stations.
  const compounds: Rect[] = [];
  const count = 3 + Math.floor(random() * 3);
  for (let tries = 0; tries < 600 && compounds.length < count; tries++) {
    const hw = Math.round(between(13, 23)), hd = Math.round(between(11, 20));
    const a = random() * Math.PI * 2, r = between(30, 128);
    const c = { x: Math.round(Math.cos(a) * r), z: Math.round(Math.sin(a) * r), hw, hd };
    if (Math.hypot(Math.abs(c.x) + hw, Math.abs(c.z) + hd) > RIM - 6) continue;
    // Keep the helipad in the open.
    if (Math.max(Math.abs(c.x) - hw, Math.abs(c.z) - hd) < 22) continue;
    if ([...stationPads, ...compounds].some(o => rectGap(o, c) < 14)) continue;
    compounds.push(c);
  }

  // Roads: a spanning tree over the helipad, the compounds and the stations, plus a couple of loops.
  const nodes: P[] = [{ x: 0, z: 0 }, ...compounds, ...stations];
  const edges: [number, number][] = [];
  const linked = new Set([0]);
  while (linked.size < nodes.length) {
    let best: [number, number] | undefined, length = Infinity;
    for (const i of linked) for (let j = 0; j < nodes.length; j++) {
      if (linked.has(j)) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
      if (d < length) { length = d; best = [i, j]; }
    }
    if (!best) break;
    edges.push(best);
    linked.add(best[1]);
  }
  const spare: [number, number, number][] = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) continue;
    spare.push([i, j, Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z)]);
  }
  spare.sort((a, b) => a[2] - b[2]);
  const loops = 2 + Math.floor(random() * 2);
  for (const [i, j, d] of spare.slice(0, loops)) if (d < 120) edges.push([i, j]);
  // Every road leaves and enters along Z, so it runs between a station's two plants and not through them.
  const roads: Trail[] = edges.map(([i, j]) => {
    const a = nodes[i], b = nodes[j];
    const mid = Math.round(a.z + (b.z - a.z) * between(.3, .7));
    const points: [number, number][] = [[a.x, a.z], [a.x, mid], [b.x, mid], [b.x, b.z]];
    return { half: ROAD_HALF, points: points.filter((p, k) => !k || p[0] !== points[k - 1][0] || p[1] !== points[k - 1][1]) };
  });

  const onRoad = (b: { x: number; z: number; width: number; depth: number }, margin: number) => rectTrailGap(b, roads) < margin;
  const flats: Rect[] = [...stationPads, ...compounds];

  // Station buildings, in the same arrangement as the authored stations so their signs and crossings fit.
  const stacks: { x: number; z: number }[] = [];
  for (const { x, z, plant, name } of stations) {
    for (const sign of [-1, 1]) {
      const side = x + sign * 11;
      const parts: Block[] = [{ x: side, z, width: 6, depth: 6, kind: plant, tag: name === "COOLING PLANT" ? "stack" : undefined }];
      if (plant === "radar") parts.push({ x: side, z: z + 13, width: 12, depth: 1, kind: "wall" });
      if (plant === "silo") parts.push({ x: side, z: z - 13, width: 8, depth: 3, kind: "freight" });
      if (plant === "turbine") parts.push({ x: x + sign * 20, z, width: 1, depth: 16, kind: "wall" });
      for (const part of parts) {
        if (onRoad(part, 1)) continue;
        blocks.push(part);
        if (part.tag === "stack") stacks.push({ x: part.x, z: part.z });
      }
    }
  }

  // Compound walls. A road that crosses one leaves a gate; a compound with fewer than two gets more.
  for (const c of compounds) {
    const sides = [
      { alongX: true, fixed: c.z + c.hd, from: c.x - c.hw - .5, to: c.x + c.hw + .5 },
      { alongX: true, fixed: c.z - c.hd, from: c.x - c.hw - .5, to: c.x + c.hw + .5 },
      { alongX: false, fixed: c.x + c.hw, from: c.z - c.hd + .5, to: c.z + c.hd - .5 },
      { alongX: false, fixed: c.x - c.hw, from: c.z - c.hd + .5, to: c.z + c.hd - .5 },
    ];
    const step = .5;
    const gaps = sides.map(s => {
      const cells: boolean[] = [];
      for (let t = s.from; t <= s.to + 1e-6; t += step) {
        const [x, z] = s.alongX ? [t, s.fixed] : [s.fixed, t];
        cells.push(trailGap(roads, x, z) < 1.4);
      }
      return cells;
    });
    const gates = () => gaps.reduce((n, cells) => n + cells.filter((v, i) => v && !cells[i - 1]).length, 0);
    for (let tries = 0; gates() < 2 && tries < 8; tries++) {
      const k = Math.floor(random() * 4), cells = gaps[k];
      const width = Math.round(between(12, 17)), at = Math.floor(between(4, cells.length - width - 4));
      for (let i = at; i < at + width && i < cells.length; i++) cells[i] = true;
    }
    // Now and then a corner stays open, a way to circle back.
    if (random() < .5) {
      const k = Math.floor(random() * 4), cells = gaps[k], end = random() < .5;
      for (let i = 0; i < 9; i++) cells[end ? cells.length - 1 - i : i] = true;
    }
    sides.forEach((s, k) => {
      const cells = gaps[k];
      let start = -1;
      for (let i = 0; i <= cells.length; i++) {
        const solid = i < cells.length && !cells[i];
        if (solid && start < 0) start = i;
        if (!solid && start >= 0) {
          const a = s.from + start * step, b = s.from + (i - 1) * step, length = b - a + step;
          if (length >= 2.5) {
            const mid = (a + b) / 2;
            blocks.push(s.alongX
              ? { x: mid, z: s.fixed, width: length, depth: 1, kind: "wall" }
              : { x: s.fixed, z: mid, width: 1, depth: length, kind: "wall" });
          }
          start = -1;
        }
      }
    });
  }

  const reserved: P[] = [{ x: 0, z: 0 }, ...stations];
  /** Whether a group of footprints can stand: inside the disk, off the roads and clear of everything else. */
  const clear = (parts: Block[], spacing: number, road = 1.5) => parts.every(b => {
    const reach = Math.max(b.width, b.depth) / 2;
    if (Math.hypot(b.x, b.z) + reach > RIM) return false;
    if (Math.hypot(b.x, b.z) - reach < 17) return false;
    if (onRoad(b, road)) return false;
    if (reserved.some(p => gap(b, { x: p.x, z: p.z, width: 0, depth: 0, kind: "prop" }) < 3.6)) return false;
    return blocks.every(o => gap(b, o) >= spacing);
  });
  const wild = (x: number, z: number, margin: number) => !flats.some(f => inRect(f, x, z, margin));
  const container = (x: number, z: number, long: boolean, big: boolean): Block => {
    const [l, w] = big ? [7, 2.8] : [5, 2.6];
    return { x, z, width: long ? l : w, depth: long ? w : l, kind: random() < .5 ? "cargo" : "freight" };
  };

  // The reactor housing stands alone, well off the road.
  let reactor: Block = { kind: "prop", x: 0, z: -150, width: 13.6, depth: 13.6, roof: 11.87 };
  for (let tries = 0; tries < 400; tries++) {
    const a = random() * Math.PI * 2, r = between(60, 140);
    const b: Block = { ...reactor, x: Math.round(Math.cos(a) * r * 10) / 10, z: Math.round(Math.sin(a) * r * 10) / 10 };
    if (!wild(b.x, b.z, 14) || !clear([b], 6, 6)) continue;
    reactor = b;
    break;
  }
  blocks.push(reactor);
  flats.push({ x: reactor.x, z: reactor.z, hw: 12, hd: 12 });

  // Inside the compounds: rows of containers, sometimes a plant, sometimes a stack of crates by the wall.
  for (const c of compounds) {
    const want = Math.round((c.hw * c.hd) / 80);
    for (let tries = 0, made = 0; made < want && tries < 200; tries++) {
      const long = random() < .5, big = random() < .7;
      const x = c.x + between(-c.hw + 4, c.hw - 4), z = c.z + between(-c.hd + 4, c.hd - 4);
      const one = container(Math.round(x * 2) / 2, Math.round(z * 2) / 2, long, big);
      const parts = [one];
      if (random() < .3) {
        const across = (long ? one.depth : one.width) + .12, s = random() < .5 ? -1 : 1;
        parts.push({ ...one, x: long ? one.x : one.x + s * across, z: long ? one.z + s * across : one.z, kind: one.kind === "cargo" ? "freight" : "cargo" });
      }
      if (!parts.every(p => inRect(c, p.x, p.z, -Math.max(p.width, p.depth) / 2 - 2.8)) || !clear(parts, 2.8)) continue;
      blocks.push(...parts);
      made++;
    }
    if (random() < .55) {
      for (let tries = 0; tries < 40; tries++) {
        const b: Block = { x: c.x + between(-c.hw + 6, c.hw - 6), z: c.z + between(-c.hd + 6, c.hd - 6), width: 6, depth: 6, kind: pick(["radar", "silo", "turbine"] as const) };
        if (!clear([b], 3.2)) continue;
        blocks.push(b);
        break;
      }
    }
  }

  // Wrecks and camps out in the woods: places to steer by.
  type Kit = (x: number, z: number) => Block[];
  const kits: Kit[] = [
    (x, z) => [{ x, z, width: 18, depth: 4.4, kind: "hull" }, { x: x - 4, z: z + 10, width: 6, depth: 13, kind: "wing" }, { x: x + 4, z: z - 12, width: 5, depth: 11, kind: "wing" }],
    (x, z) => [{ x, z, width: 6.4, depth: 2.7, kind: "truck" }, { x: x - 12, z: z - 14, width: 6.4, depth: 2.7, kind: "truck" }, { x: x + 14, z: z + 1, width: 2.7, depth: 6.4, kind: "truck" }],
    (x, z) => [{ x, z, width: 6.4, depth: 6.4, kind: "tank" }, { x: x + 10, z, width: 6.4, depth: 6.4, kind: "tank" }, { x: x + 5, z: z + 9, width: 6.4, depth: 6.4, kind: "tank" }, { x: x - 8, z: z + 7, width: 3, depth: 2.4, kind: "crates" }],
    (x, z) => [{ x, z, width: 7, depth: 4.4, kind: "tent" }, { x: x + 11, z: z + 3, width: 4.4, depth: 7, kind: "tent" }, { x: x + 4, z: z - 7, width: 3, depth: 2.4, kind: "crates" }],
    (x, z) => [{ x, z, width: 6.4, depth: 6.4, kind: "dish" }, { x: x + 9, z: z + 5, width: 3, depth: 2.4, kind: "crates" }],
    (x, z) => [{ x, z, width: 5, depth: 5, kind: "derrick" }, { x: x + 10, z: z - 3, width: 7, depth: 4.4, kind: "tent" }, { x: x - 8, z: z + 5, width: 3, depth: 2.4, kind: "crates" }],
  ];
  const landmarks: P[] = [];
  const wrecks = 4 + Math.floor(random() * 3);
  const deck = kits.map((k, i) => ({ k, r: random() + (i < 3 ? 0 : .3) })).sort((a, b) => a.r - b.r).map(v => v.k);
  for (let tries = 0, made = 0; made < wrecks && tries < 500; tries++) {
    const a = random() * Math.PI * 2, r = between(40, 150);
    const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    if (!wild(x, z, 22) || landmarks.some(p => Math.hypot(p.x - x, p.z - z) < 40)) continue;
    const parts = deck[made % deck.length](x, z);
    if (!clear(parts, 3, 6)) continue;
    blocks.push(...parts);
    landmarks.push({ x, z });
    flats.push({ x, z, hw: 12, hd: 12 });
    made++;
  }

  // Container yards by the roadside and loose containers in the open.
  const yards = 3 + Math.floor(random() * 3);
  for (let tries = 0, made = 0; made < yards && tries < 300; tries++) {
    const road = pick(roads), k = 1 + Math.floor(random() * (road.points.length - 1));
    const [ax, az] = road.points[k - 1], [bx, bz] = road.points[k], t = random();
    const alongX = az === bz, side = random() < .5 ? -1 : 1, out = ROAD_HALF + between(4.5, 8);
    const x = ax + (bx - ax) * t + (alongX ? 0 : side * out), z = az + (bz - az) * t + (alongX ? side * out : 0);
    if (!wild(x, z, 4)) continue;
    const row: Block[] = [];
    const n = 2 + Math.floor(random() * 3), big = random() < .6;
    for (let i = 0; i < n; i++) {
      const spacing = (big ? 7 : 5) + 3;
      const cx = x + (alongX ? (i - (n - 1) / 2) * spacing : side * 0), cz = z + (alongX ? 0 : (i - (n - 1) / 2) * spacing);
      row.push(container(cx, cz, alongX, big));
    }
    if (!clear(row, 2.8, 1.8)) continue;
    blocks.push(...row);
    made++;
  }
  for (let tries = 0, made = 0; made < 14 && tries < 400; tries++) {
    const a = random() * Math.PI * 2, r = between(22, 150);
    const one = container(Math.cos(a) * r, Math.sin(a) * r, random() < .5, random() < .6);
    if (!clear([one], 2.8)) continue;
    blocks.push(one);
    made++;
  }
  // Barrier runs: precast sections across or along the open ground, some bent into an L.
  const runs = 14 + Math.floor(random() * 8);
  for (let tries = 0, made = 0; made < runs && tries < 900; tries++) {
    const a = random() * Math.PI * 2, r = between(18, 140);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const length = (3 + Math.floor(random() * 4)) * 1.6, alongX = random() < .5;
    const parts: Block[] = [{ x, z, width: alongX ? length : .5, depth: alongX ? .5 : length, kind: "barrier" }];
    if (random() < .35) {
      const end = random() < .5 ? -1 : 1, side = random() < .5 ? -1 : 1, leg = (2 + Math.floor(random() * 2)) * 1.6;
      parts.push(alongX
        ? { x: x + end * (length / 2 - .25), z: z + side * (leg / 2 + .25), width: .5, depth: leg, kind: "barrier" }
        : { x: x + side * (leg / 2 + .25), z: z + end * (length / 2 - .25), width: leg, depth: .5, kind: "barrier" });
    }
    if (!clear(parts, 2.4, .8)) continue;
    blocks.push(...parts);
    made++;
  }

  // Zip lines, straight along X or Z over low cover, long enough to be worth the ride.
  const zips: Zip[] = [];
  const towers: P[] = [];
  const low = (x: number, z: number) => blocks.every(b => {
    const top = b.roof ?? (b.kind === "wall" || b.kind === "barrier" || b.kind === "cargo" || b.kind === "freight" || b.kind === "crates" || b.kind === "truck" || b.kind === "wing" ? 3 : 9);
    return top < 5 || gap(b, { x, z, width: 0, depth: 0, kind: "prop" }) > 2.5;
  });
  const standing = (x: number, z: number) => Math.hypot(x, z) < RIM - 8 && Math.hypot(x, z) > 20 && blocks.every(b => gap(b, { x, z, width: 0, depth: 0, kind: "prop" }) > 3.5);
  for (let tries = 0; tries < 600 && zips.length < 3; tries++) {
    const a = random() * Math.PI * 2, r = between(25, 135);
    const ax = Math.round(Math.cos(a) * r), az = Math.round(Math.sin(a) * r);
    const length = Math.round(between(44, 86)), alongX = random() < .5, s = random() < .5 ? -1 : 1;
    const bx = alongX ? ax + s * length : ax, bz = alongX ? az : az + s * length;
    if (!standing(ax, az) || !standing(bx, bz)) continue;
    if ([...towers].some(t => Math.hypot(t.x - ax, t.z - az) < 30 || Math.hypot(t.x - bx, t.z - bz) < 30)) continue;
    let ok = true;
    for (let t = 0; t <= 1 && ok; t += 1 / 40) ok = low(ax + (bx - ax) * t, az + (bz - az) * t);
    if (!ok) continue;
    zips.push({ ax, az, bx, bz });
    towers.push({ x: ax, z: az }, { x: bx, z: bz });
    reserved.push({ x: ax, z: az }, { x: bx, z: bz });
  }

  // Points: everything a run looks for lands somewhere new.
  const points: P[] = [...reserved, { x: 0, z: 0 }];
  const open = (x: number, z: number, room: number, spacing: number) => {
    if (Math.hypot(x, z) > RIM - 4) return false;
    if (blocks.some(b => gap(b, { x, z, width: 0, depth: 0, kind: "prop" }) < room)) return false;
    return points.every(p => Math.hypot(p.x - x, p.z - z) >= spacing);
  };
  const place = (ring: [number, number], room: number, spacing: number, test: (x: number, z: number) => boolean = () => true): [number, number] => {
    for (let tries = 0; tries < 4000; tries++) {
      const a = random() * Math.PI * 2, r = between(ring[0], ring[1]);
      const x = Math.round(Math.cos(a) * r * 10) / 10, z = Math.round(Math.sin(a) * r * 10) / 10;
      if (!open(x, z, room, spacing) || !test(x, z)) continue;
      points.push({ x, z });
      return [x, z];
    }
    // A crowded layout still gets every point, on the open rim of the helipad.
    const a = random() * Math.PI * 2, x = Math.cos(a) * 12, z = Math.sin(a) * 12;
    points.push({ x, z });
    return [x, z];
  };
  const offRoad = (x: number, z: number) => trailGap(roads, x, z) > .5;
  // The first relay is a short walk from the helipad; the rest spread to every side of it.
  const pads: [number, number][] = [place([7, 11], 4, 5)];
  const turn = random() * Math.PI * 2;
  for (let i = 0; i < 8; i++) {
    const want = turn + i * Math.PI / 4;
    pads.push(place([i % 2 ? 60 : 26, i % 2 ? 140 : 80], 4.2, 18, (x, z) => {
      const off = Math.abs(((Math.atan2(z, x) - want) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      return off < Math.PI / 6;
    }));
  }
  const fixtures: [number, number][] = [];
  for (let i = 0; i < 6; i++) fixtures.push(place([18, 150], 2.2, 12, offRoad));
  const armory: P[] = [];
  for (let i = 0; i < 3; i++) {
    const [x, z] = place([40, 150], 2.2, 14, (x, z) => offRoad(x, z) && blocks.some(b => b.kind === "wall" && gap(b, { x, z, width: 0, depth: 0, kind: "prop" }) < 5));
    armory.push({ x, z });
  }

  const devices: Device[] = [];
  const put = (system: Device["system"], [x, z]: [number, number]) => devices.push({ kind: "device", system, x, z, used: false });
  // Two hatches down to the lab, one on either side, each with room for its chest beside it.
  for (const side of [-1, 1]) {
    put("breach", place([40, 140], 2.6, 14, (x, z) => Math.sign(x) === side && open(x + 3, z, 2, 0) && offRoad(x, z)));
    points.push({ x: devices[devices.length - 1].x + 3, z: devices[devices.length - 1].z });
  }
  put("lift", place([20, 60], 2.6, 12));
  put("fuse", place([50, 150], 2, 14));
  put("fuse", place([50, 150], 2, 14));
  for (const zip of zips) {
    put("line", [zip.ax, zip.az]);
    put("line", [zip.bx, zip.bz]);
  }
  for (let i = 0; i < 6; i++) put("launch", place([18, 140], 2, 16));
  for (let i = 0; i < 4; i++) put("coil", place([16, 120], 2, 14));
  for (let i = 0; i < 7; i++) put("fuel", place([6, 130], 1.6, 10));

  // Footpaths from the roads out to the wrecks and the far relays.
  const paths: Trail[] = [];
  const nearestRoad = (x: number, z: number): [number, number] => {
    let best: [number, number] = [0, 0], d = Infinity;
    for (const { points: pts } of roads) for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1e-9;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
      const px = ax + dx * t, pz = az + dz * t, dd = Math.hypot(x - px, z - pz);
      if (dd < d) { d = dd; best = [px, pz]; }
    }
    return best;
  };
  for (const goal of [...landmarks, ...pads.slice(1).map(([x, z]) => ({ x, z }))]) {
    const [sx, sz] = nearestRoad(goal.x, goal.z);
    const len = Math.hypot(goal.x - sx, goal.z - sz);
    if (len < 10) continue;
    const n = Math.max(2, Math.round(len / 9)), nx = -(goal.z - sz) / len, nz = (goal.x - sx) / len, phase = random() * 6;
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, wobble = Math.sin(t * Math.PI) * Math.sin(t * 5 + phase) * 4;
      pts.push([sx + (goal.x - sx) * t + nx * wobble, sz + (goal.z - sz) * t + nz * wobble]);
    }
    paths.push({ half: PATH_HALF, points: pts });
  }

  // The woods fill what is left: thick stands with clearings between them.
  const trees: Tree[] = [];
  const density = (x: number, z: number) => .5 + .5 * Math.sin(x * .045 + seed) * Math.cos(z * .051 - seed * .7) + .25 * Math.sin((x - z) * .09 + seed * 1.3);
  const cell = 6, grid = new Map<number, Tree[]>();
  const key = (x: number, z: number) => (Math.floor(x / cell) + 100) * 1000 + Math.floor(z / cell) + 100;
  for (let tries = 0; tries < 9000 && trees.length < 640; tries++) {
    const a = random() * Math.PI * 2, r = Math.sqrt(between(24 ** 2, 172 ** 2));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (random() > density(x, z)) continue;
    if (trailGap(roads, x, z) < 2.6 || trailGap(paths, x, z) < 1.2) continue;
    if (flats.some(f => inRect(f, x, z, 3)) || towers.some(t => Math.hypot(t.x - x, t.z - z) < 5)) continue;
    if (points.some(p => Math.hypot(p.x - x, p.z - z) < 4.5)) continue;
    if (blocks.some(b => gap(b, { x, z, width: 0, depth: 0, kind: "prop" }) < 2.1)) continue;
    let crowded = false;
    for (let i = -1; i <= 1 && !crowded; i++) for (let j = -1; j <= 1 && !crowded; j++) {
      crowded = (grid.get(key(x + i * cell, z + j * cell)) ?? []).some(t => Math.hypot(t.x - x, t.z - z) < 4.4);
    }
    if (crowded) continue;
    const tree = { x, z, height: 5.2 + random() * 6.8 };
    trees.push(tree);
    grid.set(key(x, z), [...grid.get(key(x, z)) ?? [], tree]);
  }

  // Terrain: broad swells tilt the whole station; steep hills rise only in the woods.
  const swells: Bump[] = [];
  for (let i = 0; i < 5 + Math.floor(random() * 4); i++) {
    const a = random() * Math.PI * 2, r = between(30, 170);
    swells.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: between(45, 85), h: between(-3.5, 6.5) });
  }
  const hills: Bump[] = [];
  for (let i = 0; i < 10 + Math.floor(random() * 6); i++) {
    const a = random() * Math.PI * 2, r = between(40, 175);
    hills.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: between(14, 34), h: between(-2.5, 9) });
  }

  // The big dish stands on one radar building that the roads left standing.
  const mount = blocks.find(b => b.kind === "radar" && stations.some(s => s.x + 11 === b.x && s.z === b.z));
  if (mount) mount.tag = "dish";
  return {
    seed, blocks, stations, compounds, roads, paths, swells, hills, pads, fixtures, armory, zips, devices, trees, reactor, flats,
    rugged: between(8, 13),
    dish: mount ? { x: mount.x, z: mount.z } : null,
    stacks, towers,
  };
}
