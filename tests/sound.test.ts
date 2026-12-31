import assert from "node:assert/strict";
import { test } from "node:test";

/** Enough of a browser's audio to build the mixing desk. */
class FakeContext {
  static made: FakeContext[] = [];
  state = "running";
  currentTime = 0;
  sampleRate = 8;
  asked = 0;
  destination = {};
  constructor() { FakeContext.made.push(this); }
  private node = () => ({ gain: { value: 0, cancelScheduledValues() {} }, connect: (next: unknown) => next });
  createDynamicsCompressor = this.node;
  createGain = this.node;
  createMediaElementSource = this.node;
  createBiquadFilter = () => ({ ...this.node(), type: "", frequency: { value: 0 } });
  createBuffer = () => ({ getChannelData: () => new Float32Array(8) });
  resume = () => {
    this.asked++;
    return this.state === "interrupted" ? Promise.reject(new Error("still on the phone")) : Promise.resolve();
  };
}

test("a tap asks for the sound back however the phone took it away", async () => {
  const page = globalThis as unknown as Record<string, unknown>;
  const before = { Audio: page.Audio, window: page.window, AudioContext: page.AudioContext, matchMedia: page.matchMedia };
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.assign(page, {
    Audio: class { pause() {} play() { return Promise.resolve(); } }, window: { AudioContext: FakeContext }, AudioContext: FakeContext,
    matchMedia: () => ({ matches: false }),
  });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null, setItem() {} } });
  try {
    const { enableSound } = (await import("../src/sound.ts?call")) as typeof import("../src/sound.ts");
    enableSound();
    const [context] = FakeContext.made;
    assert.equal(context.asked, 0, "nothing to bring back while it plays");
    for (const [i, state] of ["suspended", "interrupted"].entries()) {
      context.state = state;
      enableSound();
      // A refusal while the call lasts must stay quiet. The next tap asks again.
      await new Promise((done) => setTimeout(done));
      assert.equal(context.asked, i + 1, state);
    }
    assert.equal(FakeContext.made.length, 1);
  } finally {
    Object.assign(page, before);
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete page.localStorage;
  }
});
