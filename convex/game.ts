import { validate } from "./snapshot";
import { v, ConvexError, type Infer } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
  env,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { consent, sample } from "./schema";
import { paginationOptsValidator } from "convex/server";

const day = 86400000;
const disabled: Infer<typeof consent> = {
  device: false,
  performance: false,
  gameplay: false,
  errors: false,
};
async function identity(ctx: QueryCtx) {
  const user = await ctx.auth.getUserIdentity();
  if (!user) throw new ConvexError("Sign in required");
  return user.subject;
}
function profile(ctx: QueryCtx, owner: string) {
  return ctx.db
    .query("players")
    .withIndex("owner", (q) => q.eq("owner", owner))
    .unique();
}
function saves(ctx: QueryCtx, owner: string) {
  return ctx.db
    .query("saves")
    .withIndex("owner", (q) => q.eq("owner", owner))
    .order("desc");
}
async function writer(ctx: MutationCtx, expected: string) {
  const owner = await identity(ctx);
  if (owner !== expected) throw new ConvexError("Account changed");
  const player = await profile(ctx, owner);
  if (player?.deleted) throw new ConvexError("Account erased");
  const window = Math.floor(Date.now() / 60000);
  const requests = player?.window === window ? player.requests + 1 : 1;
  if (requests > 40) throw new ConvexError("Retry later");
  if (player) await ctx.db.patch("players", player._id, { window, requests });
  else
    await ctx.db.insert("players", {
      owner,
      window,
      requests,
      choices: disabled,
      deleted: false,
    });
  return { owner, player, choices: player?.choices ?? disabled };
}
export const load = query({
  args: {},
  handler: async (ctx) => {
    const owner = await identity(ctx),
      player = await profile(ctx, owner);
    if (player?.deleted) throw new ConvexError("Account erased");
    return {
      owner,
      choices: player?.choices ?? disabled,
      callsign: player?.callsign ?? null,
      save: await saves(ctx, owner).first(),
      admin: isAdmin(owner),
    };
  },
});
export const privacy = mutation({
  args: { expected: v.string(), choices: consent },
  handler: async (ctx, { expected, choices }) => {
    const { owner } = await writer(ctx, expected);
    const p = await profile(ctx, owner);
    await ctx.db.patch("players", p!._id, { choices });
  },
});
export const leaderboard = query({
  args: {},
  handler: async (ctx) => {
    const top = await ctx.db
      .query("players")
      .withIndex("kills", (q) => q.gt("kills", 0))
      .order("desc")
      .take(10);
    return top.map(({ callsign, kills }) => ({
      callsign: callsign!,
      kills: kills!,
    }));
  },
});

export const setRanking = mutation({
  args: { expected: v.string(), enabled: v.boolean() },
  handler: async (ctx, { expected, enabled }) => {
    const { owner } = await writer(ctx, expected);
    const player = await profile(ctx, owner);
    const current = enabled ? await saves(ctx, owner).first() : null;
    const callsign = enabled
      ? (player?.callsign ??
        "Operator " +
          Math.floor(Math.random() * 0x100000000)
            .toString(16)
            .padStart(8, "0")
            .toUpperCase())
      : undefined;
    await ctx.db.patch("players", player!._id, {
      callsign,
      kills: current ? validate(current.payload) : undefined,
    });
    return callsign ?? null;
  },
});

export const commit = mutation({
  args: {
    expected: v.string(),
    base: v.number(),
    token: v.string(),
    payload: v.string(),
  },
  handler: async (ctx, { expected, base, token, payload }) => {
    const { owner, player } = await writer(ctx, expected);
    if (!/^[a-z0-9-]{1,64}$/i.test(token))
      throw new ConvexError("Invalid snapshot size or ID");
    const kills = validate(payload);
    const current = await saves(ctx, owner).first();
    if (current?.token === token && current.payload === payload)
      return current.revision;
    if ((current?.revision ?? 0) !== base) return null;
    if (player?.callsign && player.kills !== kills)
      await ctx.db.patch("players", player._id, { kills });
    if (current)
      await ctx.db.patch("saves", current._id, {
        expires: Date.now() + 30 * day,
      });
    if (base >= 10) {
      const oldest = await ctx.db
        .query("saves")
        .withIndex("owner", (q) =>
          q.eq("owner", owner).eq("revision", base - 9),
        )
        .unique();
      if (oldest) await ctx.db.delete("saves", oldest._id);
    }
    await ctx.db.insert("saves", {
      owner,
      revision: base + 1,
      token,
      payload,
      expires: Number.MAX_SAFE_INTEGER,
    });
    return base + 1;
  },
});
export const history = query({
  args: {},
  handler: async (ctx) => saves(ctx, await identity(ctx)).take(10),
});
export const records = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const owner = await identity(ctx);
    return ctx.db
      .query("reports")
      .withIndex("owner", (q) => q.eq("owner", owner))
      .order("desc")
      .paginate(paginationOpts);
  },
});
export const report = mutation({
  args: {
    expected: v.string(),
    session: v.string(),
    build: v.string(),
    data: sample,
  },
  handler: async (ctx, { expected, ...args }) => {
    const { owner, choices } = await writer(ctx, expected);
    if (!choices[args.data.kind]) return false;
    const valid = (x: unknown): boolean =>
      x !== null && typeof x === "object" && !Array.isArray(x)
        ? Object.values(x).every(valid)
        : typeof x === "string"
          ? /^[\w.-]{1,64}$/.test(x)
          : typeof x === "number"
            ? Number.isFinite(x) && Math.abs(x) < 1e10
            : Array.isArray(x)
              ? x.length <= 32 && x.every(valid)
              : typeof x === "boolean";
    if (![args.session, args.build, ...Object.values(args.data)].every(valid))
      throw new ConvexError("Invalid measurement");
    await ctx.db.insert("reports", {
      owner,
      ...args,
      expires: Date.now() + day * (args.data.kind === "gameplay" ? 90 : 30),
    });
    return true;
  },
});
function isAdmin(owner: string) {
  return env.ADMIN_IDS?.split(",").some((id) => id.trim() === owner) ?? false;
}
async function authorized(ctx: QueryCtx) {
  const user = await ctx.auth.getUserIdentity();
  const age = user?.fva;
  return (
    user &&
    isAdmin(user.subject) &&
    Array.isArray(age) &&
    typeof age[1] === "number" &&
    age[1] >= 0 &&
    age[1] <= 30
  );
}
export const dashboard = query({
  args: {},
  handler: async (ctx) => {
    if (!(await authorized(ctx))) throw new ConvexError("Admin MFA required");
    const rows = await ctx.db.query("reports").order("desc").take(2000);
    return rows.map(({ build, data, _creationTime }) => ({
      build,
      data,
      at: _creationTime,
    }));
  },
});
export const expire = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    for (const name of ["saves", "reports"] as const) {
      const rows = await ctx.db
        .query(name)
        .withIndex("expiry", (q) => q.lt("expires", now))
        .take(name === "saves" ? 10 : 500);
      for (const row of rows) await ctx.db.delete(row._id);
    }
  },
});
export const eraseMine = mutation({
  args: { expected: v.string() },
  handler: async (ctx, { expected }) => {
    const owner = await identity(ctx);
    if (owner !== expected) throw new ConvexError("Account changed");
    await removeData(ctx, owner);
  },
});
export const erase = internalMutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => removeData(ctx, owner),
});
async function removeData(ctx: MutationCtx, owner: string): Promise<void> {
  const player = await profile(ctx, owner);
  if (player)
    await ctx.db.patch("players", player._id, {
      deleted: true,
      callsign: undefined,
      kills: undefined,
      choices: disabled,
    });
  else
    await ctx.db.insert("players", {
      owner,
      deleted: true,
      choices: disabled,
      window: 0,
      requests: 0,
    });
  for (const row of await saves(ctx, owner).take(10))
    await ctx.db.delete("saves", row._id);
  const rows = await ctx.db
    .query("reports")
    .withIndex("owner", (q) => q.eq("owner", owner))
    .take(500);
  for (const row of rows) await ctx.db.delete("reports", row._id);
  if (rows.length === 500)
    await ctx.scheduler.runAfter(0, internal.game.erase, { owner });
  else await ctx.scheduler.runAfter(300000, internal.game.forget, { owner });
}
export const forget = internalMutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const p = await profile(ctx, owner);
    if (p?.deleted) await ctx.db.delete("players", p._id);
  },
});
