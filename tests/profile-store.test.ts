import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultSave, loadSave, writeSave } from "../src/save.ts";
import { attach } from "../src/profile-store.ts";
import { putAway, takeOut, dropRun } from "../src/suspend.ts";
import { startRun } from "../src/sim/game.ts";

test("cloud progress and a suspended run bank as one snapshot without touching the guest", async () => {
  const rows = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      setItem: (k: string, v: string) => rows.set(k, v),
      getItem: (k: string) => rows.get(k),
    },
  });
  const guest = defaultSave();
  guest.silver = 42;
  writeSave(guest);
  const save = defaultSave(),
    changes: string[] = [];
  attach(JSON.stringify({ version: 1, save, run: null }), (value) =>
    changes.push(value),
  );
  assert.equal(loadSave().silver, 0);
  const run = startRun({
    map: "yard",
    charId: "scout",
    seed: 1,
    clock: 1,
    tier: 1,
    save,
  });
  save.silver = 10;
  writeSave(save);
  putAway(run, { earned: 10, quests: 0 });
  await Promise.resolve();
  assert.equal(changes.length, 1);
  assert.equal(JSON.parse(changes[0]).save.silver, 10);
  assert.equal(JSON.parse(changes[0]).run.earned, 10);
  assert.equal(takeOut()?.run.seed, 1);
  writeSave(save);
  dropRun();
  await Promise.resolve();
  assert.equal(JSON.parse(changes[1]).run, null);
  assert.equal(JSON.parse(rows.get("dead-frequency-save-v1")).silver, 42);
});
