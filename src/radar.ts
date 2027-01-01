import { airBounds } from "./sim/air-access";
import { activeEvent } from "./sim/dead-air";
import { KEY_SIGNAL } from "./hints";
import { signalColor } from "./palette";
import { FINAL_RING } from "./sim/game";
import { trails } from "./sim/trails";
import type { GameState, Interact } from "./sim/types";
import { arenaRadius, blocksFor, serviceRoad, yardPlan } from "./sim/yard";

/** Metres from the middle of the radar to its rim. */
export const RADAR_RANGE = 34;
const VAULT_RANGE = 16;
/** The canvas is square. The rim sits a little inside its edge. */
export const RADAR_SIZE = 240;
const MID = RADAR_SIZE / 2, RIM = 114;

/** Turns a world offset so the camera looks up the radar. Returns metres right and metres down. */
export function onRadar(dx: number, dz: number, camYaw: number): [number, number] {
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  return [dz * s - dx * c, -dx * s - dz * c];
}

/** Things worth pointing at from any distance: the way on, the arch once it has been seen, and the key once it is near. */
export function leads(it: Interact, away: number): boolean {
  if (it.kind === "control") return !it.used && (it.action==="generator" || it.action==="breaker" || it.action==="chamber");
  if (it.kind === "station") return typeof it.service === "string";
  if (it.kind === "portal" || it.kind === "crypt" || it.kind === "cryptexit") return true;
  if (it.kind === "bossportal") return it.discovered && !it.used;
  return it.kind === "cryptkey" && away < KEY_SIGNAL;
}

/** Finds stay off the radar. Their ground light is hint enough. */
const secrets = new Set<Interact["kind"]>(["egg", "secret", "oldmask", "boom"]);
const css = (hex: number) => "#" + hex.toString(16).padStart(6, "0");

/** Draws the field around the operator. Every kind of mark has its own shape, so none of it depends on colour. */
export function drawRadar(ctx: CanvasRenderingContext2D, g: GameState): void {
  const scale = RIM / (g.inVault ? VAULT_RANGE : RADAR_RANGE);
  const s = Math.sin(g.camYaw) * scale, c = Math.cos(g.camYaw) * scale;
  const place = (x: number, z: number) => {
    const dx = x - g.px, dz = z - g.pz;
    return [MID + dz * s - dx * c, MID - dx * s - dz * c] as const;
  };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, RADAR_SIZE, RADAR_SIZE);
  if (activeEvent(g) === "lost") {
    ctx.save();
    ctx.fillStyle = "#ff956e";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("OFFLINE", MID, MID+10);
    ctx.restore();
    return;
  }
  ctx.strokeStyle = "#d5d9de36";
  ctx.lineWidth = 2;
  for (const r of [RIM / 3, RIM * 2 / 3, RIM]) {
    ctx.beginPath();
    ctx.arc(MID, MID, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The ground, drawn in metres and turned as one layer.
  ctx.setTransform(-c, -s, s, -c, MID, MID);
  ctx.translate(-g.px, -g.pz);
  const line = (points: Iterable<readonly [number, number]>, width: number, color: string, closed = false) => {
    ctx.beginPath();
    for (const [x, z] of points) ctx.lineTo(x, z);
    if (closed) ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const ringOf = (radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  if (g.inVault) {
    ctx.lineWidth = .5;
    ctx.strokeStyle = "#b0ced5";
    ctx.strokeRect(-15.9, -15.9, 31.8, 31.8);
  } else {
    const plan = g.map === "yard" ? yardPlan() : null;
    if (plan) for (const { half, points } of plan.roads) line(points, half * 2, "#f6c8822b");
    else if (g.map === "yard") line(serviceRoad.map(({ x, z }) => [x, z] as const), 4, "#f6c8822b", true);
    for (const { half, points } of trails[g.map] ?? []) line(points, half * 2, "#f6c8822b");
    // Include the canvas corners at every rotation, even for long walls crossing the edge.
    const reach = MID * Math.SQRT2 / scale;
    for (const b of blocksFor(g.map)) {
      if (Math.abs(b.x - g.px) > reach + b.width / 2 || Math.abs(b.z - g.pz) > reach + b.depth / 2) continue;
      ctx.fillStyle = b.kind === "wall" || b.kind === "fence" || b.kind === "sandbag" ? "#b0ced5a0" : "#b3a79d78";
      ctx.fillRect(b.x - b.width / 2, b.z - b.depth / 2, b.width, b.depth);
    }
    const b = airBounds(g);
    if (b) line([[b.west,b.north],[b.east,b.north],[b.east,b.south],[b.west,b.south]],.7,"#ff7149",true);
    ringOf(arenaRadius(g.map), "#ff8753c0");
    if (g.phase === "bossmap") ringOf(FINAL_RING, "#ff3b3b");
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const diamond = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  };
  /** An arrowhead with its tip towards (dx, dy). */
  const arrow = (x: number, y: number, dx: number, dy: number, r: number) => {
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    ctx.beginPath();
    ctx.moveTo(x + ux * r, y + uy * r);
    ctx.lineTo(x - ux * r * .7 - uy * r * .8, y - uy * r * .7 + ux * r * .8);
    ctx.lineTo(x - ux * r * .3, y - uy * r * .3);
    ctx.lineTo(x - ux * r * .7 + uy * r * .8, y - uy * r * .7 - ux * r * .8);
    ctx.closePath();
    ctx.fill();
  };
  /** Where a lead sits, and whether the rim is holding it back. */
  const held = (x: number, y: number) => {
    const dx = x - MID, dy = y - MID, far = Math.hypot(dx, dy), reach = RIM - 14;
    return far <= reach ? null : [MID + dx / far * reach, MID + dy / far * reach, dx, dy] as const;
  };

  const waysOn: Interact[] = [];
  for (const it of g.interact) {
    const away = Math.hypot(it.x - g.px, it.z - g.pz);
    if (g.air && it.kind==="device" && it.system==="lift") { waysOn.push(it); continue; }
    if (it.kind==="device" && !it.used && g.phase==="stage" &&
        (it.system==="fuse" || ((it.system==="lift" || it.system==="tunnel") && !g.interact.some(k=>k.kind==="device" && k.system==="fuse" && !k.used)))) {
      waysOn.push(it);
      continue;
    }
    if (leads(it, away)) { waysOn.push(it); continue; }
    if (away * scale > RIM || secrets.has(it.kind)) continue;
    const color = signalColor(it);
    if (color === null) continue;
    const [x, y] = place(it.x, it.z);
    ctx.fillStyle = ctx.strokeStyle = css(color);
    if (it.kind === "chest" || it.kind === "control") ctx.fillRect(x - 6, y - 6, 12, 12);
    else if (it.kind !== "bossportal") {
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x + 7, y + 6);
      ctx.lineTo(x - 7, y + 6);
      ctx.closePath();
      ctx.fill();
    }
  }
  for (const it of g.interact) {
    if (it.kind !== "charge" || it.used) continue;
    const [x, y] = place(it.x, it.z);
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = it.golden ? "#ffc83d" : "#74ffe6";
    ctx.stroke();
  }

  ctx.fillStyle = "#ff3024";
  ctx.beginPath();
  const dot = Math.max(2, Math.min(5, 37 / Math.sqrt(g.enemies.length || 1)));
  const bosses: (readonly [number, number])[] = [];
  for (const e of g.enemies) {
    if (e.hp <= 0 || e.ally) continue;
    const [x, y] = place(e.x, e.z);
    if (e.boss || e.miniboss || (g.air?.pending === 0 && g.enemies.length <= 3)) { bosses.push([x, y]); continue; }
    if ((x - MID) ** 2 + (y - MID) ** 2 > RIM * RIM) continue;
    const radius = (x-MID)**2 + (y-MID)**2 < 16**2 ? 4 : dot;
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fill();
  for (const [x, y] of bosses) {
    const edge = held(x, y);
    if (edge) { arrow(...edge, 13); continue; }
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffd9c9";
    ctx.stroke();
  }

  for (const it of waysOn) {
    const [x, y] = place(it.x, it.z), edge = held(x, y);
    ctx.fillStyle = it.kind === "station" || it.kind === "control" ? css(signalColor(it)!) : g.air && it.kind==="device" ? "#d59aff" : it.kind==="device" ? "#ffc241" : it.kind === "bossportal" ? "#ff3b3b" : "#ffffff";
    if (edge) { arrow(...edge, 15); continue; }
    diamond(x, y, 12);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#041514";
    ctx.stroke();
  }

  // The operator, pointing the way he faces.
  const [fx, fy] = onRadar(Math.sin(g.yaw), Math.cos(g.yaw), g.camYaw);
  ctx.fillStyle = "#ffffff";
  arrow(MID, MID, fx, fy, 14);
}
