import { totals, track } from "./run-metrics";
import type { GameState } from "./sim/types";
import type { View } from "./render";
import type { Doc } from "../convex/_generated/dataModel";
import { graphics, graphicsPreset } from "./graphics";

export type Sample = Doc<"reports">["data"];
export const choices = {
  device: false,
  performance: false,
  gameplay: false,
  errors: false,
};
export let upload: (data: Sample) => void = () => {};
export function connect(send: typeof upload) {
  upload = send;
}
let deviceSent = false;
const lastError = new Map<string, number>();
export function reportError(code: Extract<Sample, { kind: "errors" }>["code"]) {
  const now = Date.now();
  if (!choices.errors || now - (lastError.get(code) ?? 0) < 60000) return;
  lastError.set(code, now);
  upload({ kind: "errors", code });
}
const times = new Float32Array(8192);
let count = 0,
  total = 0,
  cpu = 0,
  long = 0;
let overlay: HTMLElement | undefined;
export function reset() {
  count = total = cpu = long = 0;
}
export function toggleStats() {
  if (overlay) {
    overlay.remove();
    overlay = undefined;
    return;
  }
  overlay = document.createElement("output");
  overlay.style.cssText =
    "position:fixed;top:8px;left:8px;background:#07191ee6;color:#92fff1;padding:8px;z-index:1000;font:13px monospace;pointer-events:none";
  overlay.textContent = "Measuring…";
  document.body.append(overlay);
}
export function measure(
  game: GameState,
  view: View,
  ms: number,
  update: number,
) {
  if (choices.device && !deviceSent && navigator.onLine && !document.hidden) {
    deviceSent = true;
    const backend = view.renderer.backend;
    upload({
      kind: "device",
      renderer: "device" in backend ? "webgpu" : "webgl",
      ...families(backend),
    });
  }
  if ((!choices.performance && !overlay) || document.hidden || ms <= 0) return;
  times[count++] = ms;
  total += ms;
  cpu += update;
  if (ms > 50) long++;
  if (overlay && count % 20 === 0)
    overlay.textContent =
      Math.round((1000 * count) / total) +
      " FPS · " +
      view.renderer.backendLabel +
      (view.gpuMilliseconds > 0 ? " · GPU " + view.gpuMilliseconds.toFixed(1) + " ms" : "") +
      " · " + view.renderer.domElement.width + "×" + view.renderer.domElement.height + " · " +
      game.enemies.length +
      " enemies · " +
      view.renderer.info.render.drawCalls +
      " draws";
  if (total < 60000 && count < times.length) return;
  if (choices.performance) {
    const sorted = times.slice(0, count).sort(),
      r = view.renderer;
    upload({
      kind: "performance",
      map: game.map,
      renderer: "device" in r.backend ? "webgpu" : "webgl",
      preset: graphicsPreset(),
      aa: graphics.aa,
      shadows: graphics.shadows,
      fog: graphics.fog,
      width: r.domElement.width,
      height: r.domElement.height,
      fps: (1000 * count) / total,
      low: 1000 / sorted[Math.floor(count * 0.99)],
      p95: sorted[Math.floor(count * 0.95)],
      longFrames: long,
      enemies: game.enemies.length,
      calls: r.info.render.drawCalls,
      triangles: r.info.render.triangles,
      cpu: cpu / count,
      gpu: view.gpuMilliseconds,
      frames: count,
      shots: game.shots.length,
      scale: view.qualityScale,
      reflections: graphics.reflections,
      ...families(r.backend),
    });
  }
  reset();
}
export function finished(g: GameState, silver: number) {
  if (!choices.gameplay) return;
  const portal = g.interact.find((i) => i.kind === "bossportal");
  upload({
    kind: "gameplay",
    ...totals(),
    map: g.map,
    character: g.charId,
    tier: g.tier,
    stage: g.stage,
    round: g.air?.round ?? 0,
    kills: g.kills,
    level: g.level,
    seconds: Math.round(g.realT),
    won: g.overlay.kind === "won",
    silver,
    weapons: g.weapons.map((w) => w.id),
    tomes: g.tomes.map((t) => t.id),
    portal: portal?.used ? "used" : portal?.discovered ? "found" : "unseen",
    phase: g.phase,
  });
  track();
}

function families(backend: object) {
  const ua = navigator.userAgent;
  const browser = ua.includes("Edg/")
    ? "Edge"
    : (ua.match(/Firefox|Chrome|Safari/)?.[0] ?? "other");
  const platform =
    ua.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/)?.[0] ?? "other";
  const vendor =
    (backend as { device?: GPUDevice }).device?.adapterInfo?.vendor ?? "";
  const graphicsFamily =
    vendor.toLowerCase().match(/intel|nvidia|amd|apple|qualcomm|arm/)?.[0] ??
    "unknown";
  return { browser, platform, graphicsFamily };
}
