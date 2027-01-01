import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const consent = v.object({
  device: v.optional(v.boolean()),
  performance: v.boolean(),
  gameplay: v.boolean(),
  errors: v.boolean(),
  /** Set once the player has answered the diagnostics question, either way, so it is asked only once. */
  decided: v.optional(v.boolean()),
});
export const sample = v.union(
  v.object({
    kind: v.literal("device"),
    renderer: v.union(v.literal("webgpu"), v.literal("webgl")),
    browser: v.string(),
    platform: v.string(),
    graphicsFamily: v.string(),
  }),
  v.object({
    kind: v.literal("performance"),
    renderer: v.string(),
    preset: v.string(),
    aa: v.string(),
    shadows: v.string(),
    fog: v.string(),
    width: v.number(),
    height: v.number(),
    fps: v.number(),
    low: v.number(),
    p95: v.number(),
    longFrames: v.number(),
    enemies: v.number(),
    calls: v.number(),
    triangles: v.number(),
    cpu: v.number(),
    gpu: v.number(),
    map: v.string(),
    frames: v.number(),
    shots: v.number(),
    browser: v.string(),
    platform: v.string(),
    graphicsFamily: v.string(),
    scale: v.number(),
    reflections: v.string(),
  }),
  v.object({
    kind: v.literal("gameplay"),
    map: v.string(),
    character: v.string(),
    tier: v.number(),
    stage: v.number(),
    round: v.number(),
    kills: v.number(),
    level: v.number(),
    seconds: v.number(),
    won: v.boolean(),
    silver: v.number(),
    weapons: v.array(v.string()),
    tomes: v.array(v.string()),
    portal: v.string(),
    phase: v.string(),
    bossSeconds: v.number(),
    swarmSeconds: v.number(),
    portalSeconds: v.number(),
    bossHP: v.number(),
    damage: v.array(
      v.object({ weapon: v.string(), amount: v.number(), kills: v.number() }),
    ),
  }),
  v.object({
    kind: v.literal("errors"),
    code: v.union(
      v.literal("graphics"),
      v.literal("assets"),
      v.literal("context"),
      v.literal("exception"),
      v.literal("promise"),
    ),
  }),
);
const owner = v.string();
export default defineSchema({
  players: defineTable({
    owner,
    callsign: v.optional(v.string()),
    kills: v.optional(v.number()),
    choices: consent,
    deleted: v.boolean(),
    window: v.number(),
    requests: v.number(),
  })
    .index("owner", ["owner"])
    .index("kills", ["kills"]),
  saves: defineTable({
    owner,
    revision: v.number(),
    token: v.string(),
    payload: v.string(),
    expires: v.number(),
  })
    .index("owner", ["owner", "revision"])
    .index("expiry", ["expires"]),
  reports: defineTable({
    owner,
    build: v.string(),
    session: v.string(),
    data: sample,
    expires: v.number(),
  })
    .index("owner", ["owner"])
    .index("expiry", ["expires"]),
});
