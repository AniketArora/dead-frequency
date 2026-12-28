import { beforeEach } from "node:test";
import { mulberry32 } from "../src/math.ts";

/** The game rolls with Math.random. Every test starts on the same rolls, so a failure always comes back. SEED=n tries others. */
const seed = Number(process.env.SEED ?? 1);

beforeEach(() => {
  Math.random = mulberry32(seed);
});
