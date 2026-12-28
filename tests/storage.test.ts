import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { defaultSave, loadSave, writeSave } from "../src/save.ts";

const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

function storage(over: Partial<Storage>): void {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => over });
}

afterEach(() => {
  if (real) Object.defineProperty(globalThis, "localStorage", real);
  else delete (globalThis as { localStorage?: Storage }).localStorage;
});

const quota = () => {
  throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
};

/** Each case needs its own copy of the module, because the notice is once per page. */
async function fresh(tag: string) {
  return (await import(`../src/storage.ts?${tag}`)) as typeof import("../src/storage.ts");
}

test("a full disk never throws out of writeSave, and the save keeps its changes in memory", () => {
  storage({ getItem: () => null, setItem: quota });
  const save = defaultSave();
  save.silver = 120;
  assert.equal(writeSave(save), false);
  assert.equal(save.silver, 120);
});

test("a blocked read still starts a new save", () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    },
  });
  assert.deepEqual(loadSave(), defaultSave());
  assert.equal(writeSave(defaultSave()), false);
});

test("a working store round-trips the save", () => {
  const rows = new Map<string, string>();
  storage({ getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => void rows.set(k, v) });
  const save = defaultSave();
  save.silver = 77;
  assert.equal(writeSave(save), true);
  assert.equal(loadSave().silver, 77);
});

test("the player is told once, however many writes fail", async () => {
  const { onStorageRefused, writeStored } = await fresh("once");
  storage({ setItem: quota });
  let told = 0;
  onStorageRefused(() => told++);
  for (let i = 0; i < 5; i++) assert.equal(writeStored("k", "v"), false);
  assert.equal(told, 1);
});

test("a refusal while the page is still loading is reported once the page can show it", async () => {
  const { onStorageRefused, readStored } = await fresh("early");
  storage({ getItem: quota });
  assert.equal(readStored("df-muted"), null);
  let told = 0;
  onStorageRefused(() => told++);
  assert.equal(told, 1);
  readStored("df-music");
  assert.equal(told, 1);
});

test("the sound and preference modules load with storage blocked", async () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    },
  });
  const g = globalThis as Record<string, unknown>;
  const kept = { matchMedia: g.matchMedia, Audio: g.Audio, window: g.window };
  g.matchMedia = () => ({ matches: false });
  g.Audio = class { play() { return Promise.resolve(); } pause() {} };
  g.window = {};
  try {
    const prefs = (await import("../src/preferences.ts?blocked")) as typeof import("../src/preferences.ts");
    assert.equal(prefs.preferences.numbers, true);
    prefs.toggleOption("numbers");
    assert.equal(prefs.preferences.numbers, false);
    prefs.setDial("look", 140);
    assert.equal(prefs.levels.look, 140);
    const sound = (await import("../src/sound.ts?blocked")) as typeof import("../src/sound.ts");
    assert.equal(sound.soundOff(), false);
    sound.toggleSound();
    assert.equal(sound.soundOff(), true);
    sound.toggleMusic();
    assert.equal(sound.musicOn(), false);
  } finally {
    Object.assign(g, kept);
  }
});

test("the sliders come back where they were left, and a bad value falls back or stops at the end", async () => {
  const kept = new Map([["df-dial-music", "35"], ["df-dial-look", "900"], ["df-dial-sound", "loud"]]);
  storage({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  const g = globalThis as Record<string, unknown>, media = g.matchMedia;
  g.matchMedia = () => ({ matches: false });
  try {
    const prefs = (await import("../src/preferences.ts?dials")) as typeof import("../src/preferences.ts");
    assert.deepEqual(prefs.levels, { sound: 100, music: 35, look: 200 });
    prefs.setDial("sound", -20);
    assert.equal(kept.get("df-dial-sound"), "0");
  } finally {
    g.matchMedia = media;
  }
});
