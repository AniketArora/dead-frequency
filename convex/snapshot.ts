import { SHOP } from "../src/data/quests";
import { ConvexError } from "convex/values";

export function validate(payload: string) {
  const invalid = () => {
    throw new ConvexError("Incompatible or invalid save");
  };
  if (new TextEncoder().encode(payload).length > 850000) invalid();
  const { version, save, run } =
    JSON.parse(payload, (key, value) => {
      if (
        ["__proto__", "constructor", "prototype"].includes(key) ||
        /[<>]/.test(key) ||
        (typeof value === "string" && /[<>]/.test(value)) ||
        (typeof value === "number" && !Number.isFinite(value))
      )
        invalid();
      return value;
    }) ?? {};
  if (version !== 1 || !save) invalid();
  const natural = (n: unknown) =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  for (const key of [
    "silver",
    "runs",
    "deaths",
    "kills",
    "challenges",
    "purchased",
  ])
    if (!natural(save[key])) invalid();
  for (const key of ["quests", "unlocks", "disabledItems"])
    if (
      !Array.isArray(save[key]) ||
      !save[key].every((x: unknown) => typeof x === "string")
    )
      invalid();
  for (const key of ["charXp", "shop", "skins", "counters"]) {
    const entries = save[key];
    if (!entries || typeof entries !== "object" || Array.isArray(entries))
      invalid();
    for (const value of Object.values(entries)) {
      if (
        key === "skins"
          ? typeof value !== "string"
          : typeof value !== "number" || !Number.isFinite(value)
      )
        invalid();
    }
  }
  for (const [id, level] of Object.entries(save.shop)) {
    const item = SHOP.find((entry) => entry.id === id);
    if (!item || !natural(level) || Number(level) > item.prices.length)
      invalid();
  }
  if (run !== null) {
    const g = run?.run;
    if (
      !g ||
      g.over !== false ||
      typeof g.charId !== "string" ||
      typeof g.map !== "string" ||
      !Array.isArray(g.weapons) ||
      !Array.isArray(g.enemies) ||
      !Number.isFinite(run.earned) ||
      !natural(run.quests)
    )
      invalid();
  }
  return save.kills as number;
}
