import assert from "node:assert/strict";
import { test } from "node:test";
import { fly } from "../scripts/pilot.ts";
import { mulberry32 } from "../src/math.ts";
import { defaultSave } from "../src/save.ts";

/** A sound player loses some runs, so each map gets a few. Losing all of them means the map cannot be finished. */
for (const [map, tier] of [["yard", 1], ["dune", 1], ["fog", 3]] as const) {
  test(`${map}: a new player can fight through to the final boss and get out`, () => {
    const real = Math.random, ends: string[] = [];
    try {
      for (let seed = 1; seed <= 6; seed++) {
        Math.random = mulberry32(seed * 7717);
        const save = defaultSave(), g = fly(save, { map, tier, charId: "scout", seed });
        ends.push(`${g.overlay.kind} by "${g.hurtBy}" in ${g.phase} at ${g.realT.toFixed(0)} s, level ${g.level}`);
        assert.ok(g.over, `the run never ended: ${ends.at(-1)}`);
        if (g.overlay.kind !== "won") continue;
        assert.ok((save.counters.finals ?? 0) > 0 && save.silver > 0 && save.runs === 1);
        return;
      }
      assert.fail(ends.join("\n"));
    } finally {
      Math.random = real;
    }
  });
}
