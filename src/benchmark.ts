import "./account.css";
import { defaultSave } from "./save";
import { spawnEnemy, startRun, step, terrainY } from "./sim/game";
import type { View } from "./render";
import { graphics, graphicsPreset } from "./graphics";

export async function benchmark(view: View, hud: HTMLElement) {
  const save = defaultSave();
  const make = () =>
    startRun({
      map: "yard",
      tier: 1,
      charId: "scout",
      seed: 42,
      clock: 1,
      save,
    });
  const status = document.createElement("output");
  status.className = "notice";
  document.body.append(status);
  hud.hidden = true;
  const frame = () =>
    new Promise<number>((resolve) => requestAnimationFrame(resolve));
  const results = [];
  try {
    status.textContent = "Benchmark · Loading Station 07";
    await view.prepare("yard", false, () => true, make());
    view.live = true;
    view.enterMap(make());
    for (const [scene, n] of [
      ["Empty", 0],
      ["Camera turn", 0],
      ["Patrol", 100],
      ["Crowd", 300],
      ["Swarm", 500],
      ["Boss", 80],
    ] as const) {
      status.textContent = "Benchmark · " + scene;
      const g = make();
      g.enemies = [];
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996,
          r = 5 + i * 0.041,
          x = g.px + Math.sin(a) * r,
          z = g.pz + Math.cos(a) * r;
        const boss = scene === "Boss" && i === 0;
        spawnEnemy(
          g,
          boss
            ? "stageboss"
            : ["shambler", "crawler", "bonewalker", "mummy"][i % 4],
          100000,
          0,
          1,
          { x, z, y: terrainY(g, x, z), boss },
        );
      }
      const times: number[] = [];
      let last = await frame(),
        cpu = 0,
        elapsed = 0,
        warm = 0;
      for (let i = 0; i < 150; i++) {
        const now = await frame();
        const start = performance.now();
        if (n)
          step(
            g,
            { mx: 0, mz: 0, jump: false, slam: false, flex: false },
            1 / 60,
            save,
          );
        if (scene === "Camera turn") g.camYaw = (i * Math.PI) / 60;
        if (i >= 30 || warm >= 1500) {
          times.push(now - last);
          cpu += performance.now() - start;
          elapsed += now - last;
        } else warm += now - last;
        view.sync(g, now - last);
        last = now;
        if (times.length >= 5 && elapsed >= 5000) break;
      }
      times.sort((a, b) => a - b);
      const info = view.renderer.info.render;
      results.push({
        scene,
        enemies: g.enemies.length,
        frames: times.length,
        fps: (1000 * times.length) / elapsed,
        p95: times[Math.floor(times.length * 0.95)],
        p99: times[Math.floor(times.length * 0.99)],
        longFrames: times.filter((t) => t > 50).length,
        cpu: cpu / times.length,
        gpu: view.gpuMilliseconds,
        calls: info.drawCalls,
        triangles: info.triangles,
        width: view.renderer.domElement.width,
        height: view.renderer.domElement.height,
      });
    }
    const report = {
      build: import.meta.env.VITE_BUILD_ID || "development",
      renderer: "device" in view.renderer.backend ? "webgpu" : "webgl",
      preset: graphicsPreset(),
      graphics,
      results,
    };
    const dialog = document.createElement("dialog");
    dialog.className = "account";
    for (const r of results) {
      const p = document.createElement("p");
      p.textContent =
        r.scene +
        " · " +
        r.fps.toFixed(1) +
        " FPS · p95 " +
        r.p95.toFixed(1) +
        " ms";
      dialog.append(p);
    }
    const link = document.createElement("a");
    link.textContent = "Download benchmark JSON";
    link.download = "dead-frequency-benchmark.json";
    link.style.color = "#69efda";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    const close = document.createElement("button");
    close.textContent = "Back to menu";
    close.onclick = () => dialog.close();
    dialog.append(link, close);
    document.body.append(dialog);
    dialog.onclose = () => {
      URL.revokeObjectURL(link.href);
      dialog.remove();
    };
    dialog.showModal();
  } finally {
    view.live = false;
    hud.hidden = false;
    status.remove();
  }
}
