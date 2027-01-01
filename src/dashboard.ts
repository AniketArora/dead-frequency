import type { Sample } from "./metrics";

export function dashboard(
  panel: HTMLElement,
  rows: { build: string; data: Sample; at: number }[],
) {
  const groups = new Map<string, number[]>(),
    releases = new Map<string, Map<string, number[]>>();
  function record(key: string, value: number, table = groups) {
    const group = table.get(key) ?? [];
    group.push(value);
    table.set(key, group);
  }
  const counts = new Map<string, number>();
  for (const { build, data: d } of rows) {
    if (d.kind === "device" || d.kind === "errors") {
      const key =
        d.kind === "device"
          ? [
              build,
              d.platform,
              d.browser,
              d.graphicsFamily,
              d.renderer,
              "play sessions",
            ].join(" · ")
          : [build, d.code, "error reports"].join(" · ");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (d.kind === "performance") {
      const target = [
        d.renderer,
        d.preset,
        d.map,
        d.width,
        d.height,
        Math.floor(d.enemies / 50) * 50,
      ].join(" · ");
      const versions = releases.get(target) ?? new Map<string, number[]>();
      record(build, d.p95, versions);
      releases.set(target, versions);
      record([build, d.renderer, d.preset, d.map, "FPS"].join(" · "), d.fps);
    }
    if (d.kind === "gameplay") {
      for (const metric of [
        d.map,
        d.character,
        ...d.weapons,
        ...d.tomes,
        d.phase,
        d.portal,
      ])
        record([build, metric, "win %"].join(" · "), d.won ? 100 : 0);
      record(build + " · silver", d.silver);
      for (const entry of d.damage)
        record(
          build + " · " + entry.weapon + " · direct DPS",
          entry.amount / Math.max(1, d.seconds),
        );
      if (d.bossHP) record(build + " · " + d.map + " · peak boss HP", d.bossHP);
      if (d.portalSeconds >= 0)
        record(
          build + " · " + d.map + " · arch discovery (s)",
          d.portalSeconds,
        );
    }
  }
  const title = document.createElement("h2");
  title.textContent = "Latest " + rows.length + " reports";
  panel.append(title);
  const mean = (values: number[]) =>
    values.reduce((a, b) => a + b, 0) / values.length;
  function line(text: string) {
    const p = document.createElement("p");
    p.textContent = text;
    panel.append(p);
  }
  for (const [key, count] of counts) line(key + " · " + count);
  for (const [target, versions] of releases) {
    const [a, b] = [...versions];
    if (
      a &&
      b &&
      Math.min(a[1].length, b[1].length) >= 20 &&
      mean(a[1]) > 1.2 * mean(b[1])
    )
      line(
        "Check frame times · " +
          target +
          " · " +
          a[0] +
          " p95 over 20% slower than " +
          b[0],
      );
  }
  for (const [key, values] of groups)
    line(key + " · " + mean(values).toFixed(1) + " (n=" + values.length + ")");
}
