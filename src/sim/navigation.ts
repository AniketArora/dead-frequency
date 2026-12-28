import { arenaRadius, blockedShot, blocksFor, obstructed, resolveBlocks } from "./yard";
import type { GameState, Enemy } from "./types";

type Target = Pick<GameState, "map" | "px" | "pz">;
type Point = { x: number; z: number };
/** `over` means no way round is left, and the straight line leads over the cover. */
type Way = Point & { over?: boolean };
type Corner = Point & { links: { to: Corner; length: number }[]; cost: number; visited: boolean };

const distance = (a: Point, b: Point) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

// A visibility graph is shared by all walkers of the same size. Only the
// distances back to the moving player need refreshing during a chase.
class Routes {
  corners: Corner[] = [];
  /** Reachable corners, nearest to the player first. */
  ranked: Corner[] = [];
  goal = { x: Infinity, z: Infinity };
  clearance: number;
  map: string;

  constructor(map: string, radius: number, rim: number) {
    this.map = map;
    this.clearance = radius - .015;
    for (const b of blocksFor(map)) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = b.x + sx * (b.width/2 + radius + .1);
        const z = b.z + sz * (b.depth/2 + radius + .1);
        // A corner past the rim leads nowhere. The body would lean on the edge of the arena for good.
        if (x * x + z * z > rim * rim || obstructed(x,z,radius,map)) continue;
        const corner: Corner = { x, z, links: [], cost: Infinity, visited: false };
        for (const other of this.corners) {
          if (blockedShot(x,z,other.x,other.z,map,this.clearance)) continue;
          const length = distance(corner, other);
          corner.links.push({ to: other, length });
          other.links.push({ to: corner, length });
        }
        this.corners.push(corner);
      }
    }
  }

  update(g: Target, radius: number) {
    if (Math.abs(g.px - this.goal.x) + Math.abs(g.pz - this.goal.z) < .6) return;
    this.goal = { x: g.px, z: g.pz };
    const end = { ...this.goal };
    resolveBlocks(end,radius,this.map);
    for (const c of this.corners) {
      c.visited = false;
      c.cost = blockedShot(c.x,c.z,end.x,end.z,this.map,this.clearance) ? Infinity : distance(c,end);
    }
    this.ranked.length = 0;
    for (;;) {
      let best: Corner | undefined;
      let least = Infinity;
      for (const c of this.corners) {
        if (c.visited || c.cost >= least) continue;
        best = c;
        least = c.cost;
      }
      if (!best) return;
      best.visited = true;
      this.ranked.push(best);
      for (const { to, length } of best.links) {
        if (least + length < to.cost) to.cost = least + length;
      }
    }
  }
}

const charts = new Map<string, Routes>();
function routesFor(map: string, radius: number, rim: number) {
  const key = `${map} ${radius} ${rim}`;
  let routes = charts.get(key);
  if (!routes) charts.set(key, routes = new Routes(map, radius, rim));
  return routes;
}

/** Works out the ways around a map's cover for one body size. The first chase does this by itself, but mid-fight it costs a frame. */
export function chart(map: string, radius: number, rim = arenaRadius(map)): void {
  routesFor(map, radius, rim);
}

/** The corner to walk to next, or null while the straight line to the player is open. No route leaves the `rim`. */
export function chaseTarget(g: Target, e: Pick<Enemy, "x" | "z" | "r">, rim = arenaRadius(g.map)): Way | null {
  const clearance = e.r - .015;
  if (!blockedShot(e.x,e.z,g.px,g.pz,g.map,clearance)) return null;
  if (obstructed(g.px,g.pz,clearance,g.map)) {
    const end = { x: g.px, z: g.pz };
    resolveBlocks(end,e.r,g.map);
    if (!blockedShot(e.x,e.z,end.x,end.z,g.map,clearance)) return end;
  }
  const routes = routesFor(g.map, e.r, rim);
  routes.update(g,e.r);
  let cost = Infinity;
  let next: Way = { x: g.px, z: g.pz, over: true };
  for (const c of routes.ranked) {
    // Corners are ranked, so nothing past this one can lead to a shorter route.
    if (c.cost >= cost) break;
    const d = distance(c,e);
    if (d < .06 || d + c.cost >= cost || blockedShot(e.x,e.z,c.x,c.z,g.map,routes.clearance)) continue;
    cost = d + c.cost;
    next = c;
  }
  return next;
}

const plans = new WeakMap<Enemy, { next: Way | null; until: number }>();

/**
 * `chaseTarget`, remembered for about a tenth of a second. Walkers take turns to
 * replan, and one that has nearly reached its corner replans straight away.
 */
export function steer(g: GameState, e: Enemy, rim?: number): Way | null {
  const plan = plans.get(e);
  if (plan && g.realT < plan.until && (!plan.next || distance(plan.next, e) > .3)) return plan.next;
  const next = chaseTarget(g, e, rim);
  const until = g.realT + .075 + (e.id % 6) * .0085;
  if (plan) {
    plan.next = next;
    plan.until = until;
  } else plans.set(e, { next, until });
  return next;
}
