import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { defaultSave } from "../src/save";
import { startRun } from "../src/sim/game";
const modules = import.meta.glob("../convex/**/*.ts");
function setup() {
  const t = convexTest(schema, modules);
  return {
    t,
    a: t.withIdentity({ subject: "a" }),
    b: t.withIdentity({ subject: "b" }),
  };
}
const save = defaultSave();
const run = {
  run: startRun({
    charId: "scout",
    map: "yard",
    seed: 42,
    clock: 1,
    tier: 1,
    save,
  }),
  earned: 0,
  quests: 0,
};
const snapshot = {
  expected: "a",
  base: 0,
  token: "first",
  payload: JSON.stringify({ version: 1, save, run }),
};
test("ownership, atomic run recovery, version conflicts and retries", async () => {
  const { t, a, b } = setup();
  await expect(t.query(api.game.load)).rejects.toThrow();
  expect(await a.mutation(api.game.commit, snapshot)).toBe(1);
  expect(await a.mutation(api.game.commit, snapshot)).toBe(1);
  expect(
    await a.mutation(api.game.commit, { ...snapshot, token: "stale" }),
  ).toBeNull();
  await expect(b.mutation(api.game.commit, snapshot)).rejects.toThrow();
  expect(await b.query(api.game.history)).toEqual([]);
  expect((await a.query(api.game.load)).save?.payload).toBe(snapshot.payload);
  await expect(a.query(api.game.dashboard)).rejects.toThrow();
});
test("history bounded, malformed saves refused, deletion prevents replay", async () => {
  const { t, a } = setup();
  for (let base = 0; base < 12; base++)
    await a.mutation(api.game.commit, {
      ...snapshot,
      base,
      token: String(base),
    });
  expect(await a.query(api.game.history)).toHaveLength(10);
  await expect(
    a.mutation(api.game.commit, { ...snapshot, payload: "{}" }),
  ).rejects.toThrow();
  await t.mutation(internal.game.erase, { owner: "a" });
  expect(await a.query(api.game.history)).toEqual([]);
  await expect(a.mutation(api.game.commit, snapshot)).rejects.toThrow();
});
test("consent enforced by category on the server and can be withdrawn", async () => {
  const { a, b } = setup();
  const args = {
    expected: "a",
    build: "dev",
    session: "fixture",
    data: { kind: "errors", code: "context" },
  } as const;
  expect(await a.mutation(api.game.report, args)).toBe(false);
  const choices = { errors: true, performance: false, gameplay: false };
  await a.mutation(api.game.privacy, { expected: "a", choices });
  expect(await a.mutation(api.game.report, args)).toBe(true);
  await a.mutation(api.game.privacy, {
    expected: "a",
    choices: { ...choices, errors: false },
  });
  expect(await a.mutation(api.game.report, args)).toBe(false);
  const opts = { paginationOpts: { numItems: 10, cursor: null } };
  expect((await b.query(api.game.records, opts)).page).toHaveLength(0);
  expect((await a.query(api.game.records, opts)).page).toHaveLength(1);
});
test("the diagnostics question is remembered once answered, and a no sends nothing", async () => {
  const { a } = setup();
  await a.mutation(api.game.commit, snapshot);
  expect((await a.query(api.game.load)).choices.decided).toBeFalsy();
  const no = {
    device: false,
    performance: false,
    gameplay: false,
    errors: false,
    decided: true,
  };
  await a.mutation(api.game.privacy, { expected: "a", choices: no });
  const state = await a.query(api.game.load);
  expect(state.choices).toEqual(no);
  expect(
    await a.mutation(api.game.report, {
      expected: "a",
      build: "dev",
      session: "fixture",
      data: { kind: "errors", code: "context" },
    }),
  ).toBe(false);
});
test("rejects malformed, oversized and out-of-range progression", async () => {
  const { a } = setup();
  for (const payload of [
    "x".repeat(850001),
    JSON.stringify({ version: 1, run: null, save: { ...save, silver: -1 } }),
    JSON.stringify({
      version: 1,
      run: null,
      save: { ...save, shop: { silver: 200 } },
    }),
  ]) {
    await expect(
      a.mutation(api.game.commit, { ...snapshot, payload }),
    ).rejects.toThrow();
  }
});
test("player data removal cannot target another player", async () => {
  const { a, b } = setup();
  await a.mutation(api.game.commit, snapshot);
  await expect(
    b.mutation(api.game.eraseMine, { expected: "a" }),
  ).rejects.toThrow();
  expect(await a.query(api.game.history)).toHaveLength(1);
  await a.mutation(api.game.eraseMine, { expected: "a" });
  expect(await a.query(api.game.history)).toHaveLength(0);
});
test("an allowlisted admin must have recent second-factor verification", async () => {
  const { t, a } = setup();
  process.env.ADMIN_IDS = "a";
  try {
    await expect(a.query(api.game.dashboard)).rejects.toThrow();
    for (const age of [-1, 31])
      await expect(
        t
          .withIdentity({ subject: "a", fva: [0, age] })
          .query(api.game.dashboard),
      ).rejects.toThrow();
    expect(
      await t
        .withIdentity({ subject: "a", fva: [0, 0] })
        .query(api.game.dashboard),
    ).toEqual([]);
    await expect(
      t.withIdentity({ subject: "b", fva: [0, 0] }).query(api.game.dashboard),
    ).rejects.toThrow();
  } finally {
    delete process.env.ADMIN_IDS;
  }
});

test("public rankings follow accepted saves, opt-in, withdrawal and deletion", async () => {
  const { t, a, b } = setup();
  const score = (kills: number) =>
    JSON.stringify({ version: 1, save: { ...save, kills }, run: null });
  const board = () => t.query(api.game.leaderboard, {});
  await a.mutation(api.game.commit, { ...snapshot, payload: score(31) });
  expect(await board()).toEqual([]);
  await expect(
    b.mutation(api.game.setRanking, { expected: "a", enabled: true }),
  ).rejects.toThrow();
  const first = await a.mutation(api.game.setRanking, {
    expected: "a",
    enabled: true,
  });
  const second = await b.mutation(api.game.setRanking, {
    expected: "b",
    enabled: true,
  });
  expect(first).toMatch(/^Operator [A-F0-9]{8}$/);
  expect(await board()).toEqual([{ callsign: first, kills: 31 }]);
  await b.mutation(api.game.commit, {
    ...snapshot,
    expected: "b",
    payload: score(45),
  });
  await a.mutation(api.game.commit, {
    ...snapshot,
    token: "stale",
    payload: score(999),
  });
  expect(await board()).toEqual([
    { callsign: second, kills: 45 },
    { callsign: first, kills: 31 },
  ]);
  await b.mutation(api.game.setRanking, { expected: "b", enabled: false });
  await a.mutation(api.game.eraseMine, { expected: "a" });
  expect(await board()).toEqual([]);
});

test("device reports require separate consent and expire after 30 days", async () => {
  const { a } = setup();
  const args = {
    expected: "a",
    session: "fixture",
    build: "dev",
    data: {
      kind: "device",
      renderer: "webgpu",
      platform: "Windows",
      browser: "Chrome",
      graphicsFamily: "intel",
    },
  } as const;
  expect(await a.mutation(api.game.report, args)).toBe(false);
  await a.mutation(api.game.privacy, {
    expected: "a",
    choices: {
      device: true,
      performance: false,
      errors: false,
      gameplay: false,
    },
  });
  expect(await a.mutation(api.game.report, args)).toBe(true);
  const { page } = await a.query(api.game.records, {
    paginationOpts: { numItems: 10, cursor: null },
  });
  expect(page[0].expires - page[0]._creationTime).toBeCloseTo(
    30 * 86400000,
    -3,
  );
});
