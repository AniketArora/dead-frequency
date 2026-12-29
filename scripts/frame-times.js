// Run in the phone's remote console during gameplay. Each row covers 30 seconds of active play.
(async function measureFrames(seconds = 180) {
  const view = window.__view;
  const game = window.__df().game;
  if (!view || !game) throw new Error("Deploy before measuring frame times");
  const { renderer } = view;
  const canvas = renderer.domElement;
  const backend = renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL";
  const rows = [];
  let previous, calls, elapsed = 0;
  while (elapsed < seconds * 1000) {
    const intervals = [];
    let duration = 0, peakEnemies = 0;
    const target = Math.min(30000, seconds * 1000 - elapsed);
    while (duration < target) {
      const now = await new Promise(requestAnimationFrame);
      if (window.__df().game !== game || game.over) throw new Error("Run ended before measurement finished");
      if (document.hidden || game.overlay.kind !== "none") {
        previous = undefined;
        continue;
      }
      if (calls === renderer.info.render.calls) continue;
      calls = renderer.info.render.calls;
      if (previous !== undefined) {
        intervals.push(now - previous);
        duration += now - previous;
      }
      previous = now;
      peakEnemies = Math.max(peakEnemies, game.enemies.length);
    }
    elapsed += duration;
    intervals.sort((a, b) => a - b);
    const row = {
      backend, seconds: Math.round(elapsed / 1000), peakEnemies,
      output: canvas.width + "x" + canvas.height,
      fps: Math.round(intervals.length * 10000 / duration) / 10,
      p95ms: Math.round(intervals[Math.ceil(intervals.length * .95) - 1] * 10) / 10,
    };
    rows.push(row);
    console.table([row]);
  }
  return rows;
})();
