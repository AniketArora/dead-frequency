import type { ItemDef } from "./data/items";
import { capBonus, diminishing, round2 } from "./math";
import { statName } from "./sim/game";

function special(id: string, n: number): string {
  const chance = (base: number, k: number) => round2(100*diminishing(base,n,k)) + "%";
  switch (id) {
    case "anvil": return "Weapon upgrades roll 3 bonuses instead of 2";
    case "bigbonk": return `${1.5*n+.5}% base chance to strike for ×${10+10*n} damage`;
    case "cleaver": return `+${.5*n} blood buildup per hit`;
    case "dragonfire": return "Hits can ignite targets and leave 3s fire pools";
    case "energy": return `${2+2*n} electric shots every 4s`;
    case "fork": return `${14*n}% base chance of ×${round2(4+.15*n)} damage`;
    case "ring": return "Collectible only · No combat bonus";
    case "holy": return "Every 1.5s, healing damages nearby enemies";
    case "icecube": return `${chance(.4,.6)} base freeze chance plus a second ice strike roll`;
    case "daggeritem": return `1% execution chance · +${n}% damage per execution`;
    case "orb": return "Hits can stun for 3s and trigger lightning";
    case "lamp": return `+${n} on-hit effect rolls`;
    case "steelpot": return `+${capBonus(n)} weapon level cap`;
    case "gloves": return `${chance(.08,.5)} base chance of a ${10+5*n} m blast`;
    case "snek": return `+${4*n} poison on hit · Can burst for bonus damage`;
    case "souls": return "Kills launch 2 soul strikes";
    case "speedboi": return `Below half HP, slow time and deal double damage for ${Math.min(15,8+2*n)}s`;
    case "meatball": return `25% base blast chance · ${Math.min(8,3+n)} m radius · 65% damage`;
    case "magnet": return "100 m XP pickup range";
    case "hat": return `+${capBonus(n)} tome level cap`;
    case "zawarudo": return `Survive ${n} lethal hit${n===1?"":"s"} at 1 HP · Slow time for 3s`;
    case "beefy": return `+${round2(.2*n)}% damage per max HP and shield point`;
    case "bob": return "Summon an ally every 14 m travelled";
    case "boblight": return `Clear nearby non-boss enemies every ${Math.max(5,45-3*n)}s`;
    case "ccgreen": return `+${2*n}% luck per chest · +${10*n}% chest price modifier`;
    case "cursedgloves": return "−20% max HP per copy · Hits can trigger a 4 m hex";
    case "demonsoul": return `+0.1% damage per kill for ${1000*n} kills`;
    case "eagle": return `Hits can launch targets · +${66*n}% damage to airborne enemies`;
    case "goggles": return `Up to +${100*n}% damage below half HP`;
    case "gasmask": return "+0.5% armor and overheal per poisoned enemy, up to a cap";
    case "tonic": return `Critical hits can shock enemies within ${Math.min(8,3+n)} m`;
    case "kevin": return `${Math.min(100,25*n)}% chance to take 4 damage on weapon hits`;
    case "mirror": return `Retaliate when hit · ${Math.max(4,8-n)}s cooldown`;
    case "quin": return "50% chance for thorns to splash at half damage";
    case "scarf": return `+${50*n}% damage while jumping`;
    case "shard": return `Moving XP shards deal ${4+n} base damage`;
    case "slurp": return "Every 9s, hit nearby enemies and heal 7.5% max HP";
    case "cannon": return `${chance(.2,.5)} base chance to fire for ${100+40*n}% damage`;
    case "spiky": return `+${2*n} thorns per 1% armor`;
    case "barrel": return `When hit, inflict ${5*n} poison within ${7+n} m`;
    case "skates": return `Up to +${40*n}% attack speed from movement`;
    case "beacon": return `Heal ${2.5*n}% HP per 0.5s near relays · +${2*n} relays in later stages`;
    case "knuckles": return `+${25*n}% damage within ${8+2*n} m`;
    case "campfire": return `Heal ${round2(1100*n/60)} HP/s after standing still for 0.6s`;
    case "cloak": return "+30% speed for 2s when hit, stacks on repeated hits";
    case "ccred": return `+${2.5*n}% damage per chest`;
    case "demonblade": return `With lifesteal, ${Math.min(100,25*n)}% chance to heal 4 HP on hit`;
    case "bloodhp": return `+0.5 max HP per kill for ${200*n} kills`;
    case "echo": return "15% chance of double XP drops";
    case "plug": return `When hit, shock up to ${6+4*n} enemies`;
    case "feathers": return "Jumping boosts speed for 0.8s";
    case "gshield": return `+${6*n} gold when hit`;
    case "sneakers": return `+${round2(.05+.05*n)} gold per metre`;
    case "idle": return `+4% damage per second standing still, up to +${100*n}%`;
    case "moldygloves": return `Spread ${10*n} poison within 15 m every 8.5s`;
    case "shroud": return `After dodging, move 30% faster and hit for ×${2+.5*n} damage`;
    case "pumpkin": return `+${18*n}% pumpkin rewards · More supplies on later stages`;
    case "mitts": return "Every 10s, stun for 3s and deal triple damage within 8 m";
    case "transfusion": return `+${round2(.35*n)} blood buildup per hit`;
    case "borgar": return `${Math.min(100,1+n)}% ration drop chance · Heals 10 HP + 8% max HP`;
    case "buster": return `+${15*n}% damage to elites and bosses`;
    case "cactus": return `When hit, retaliate ${2*n} times for ${5*n} damage plus thorns`;
    case "doll": return `Curse up to ${2*n} enemies for 4s`;
    case "ghost": return `Using a station summons ${6*n} ghosts for 30s`;
    case "goldglove": return n < 7 ? `${15*n}% chance to earn 1 extra gold per kill` : `+${round2(.15*n)} gold per kill on average`;
    case "icecrystal": return `${chance(.075,.75)} base freeze chance for ${Math.min(6,round2(2.5+.1*n))}s`;
    case "key": return `${round2(100*n/(10+n))}% chance to open chests for free`;
    case "cheese": return `+${round2(.4*n)} base poison buildup per hit`;
    case "glasses": return `+${20*n}% damage to enemies above 90% HP`;
    case "wrench": return `+${4*n}% relay charge rate · +${7.5*n}% relay rewards`;
    default: return "";
  }
}

export function describeItem(item: ItemDef, count = 1): string {
  const stats = (item.stats ?? []).map(s => {
    const percent = s.pct !== undefined || Math.abs(s.flat!) < 1;
    const value = round2((s.pct ?? s.flat!) * count * (percent ? 100 : 1));
    return `${value > 0 ? "+" : ""}${value}${percent ? "%" : ""} ${statName(s.id)}${s.id === "regen" && !percent ? "/min" : ""}`;
  });
  return [...stats, special(item.id, count)].filter(Boolean).join(" · ");
}

/** What taking one more would leave the player with. */
export function describeItemOffer(item: ItemDef, owned: number): string {
  return describeItem(item, Math.min(item.cap, owned + 1));
}
