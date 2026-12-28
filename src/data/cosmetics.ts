export type HatDef = {
  id: string;
  name: string;
  color: number;
  reward: number;
  how: string;
};

export type SkinUnlock =
  | { kind: "kills"; n: number }
  | { kind: "speed" }
  | { kind: "t3final" }
  | { kind: "crypt"; sec: number }
  | { kind: "rank"; n: number }
  | { kind: "kevin" };

export type SkinDef = {
  id: string;
  charId: string;
  name: string;
  color: number;
  unlock: SkinUnlock | "default";
};

export const HATS: HatDef[] = [
  { id: "frogblue", name: "Blue frog", color: 0x3a6ad4, reward: 1, how: "Find the frogs on Yard stage 2" },
  { id: "froggreen", name: "Green frog", color: 0x3d9a44, reward: 1, how: "Find the frogs on Yard stage 1" },
  { id: "frogred", name: "Red frog", color: 0xc43a3a, reward: 1, how: "Find the frogs on Yard stage 3" },
  { id: "santa", name: "Santa hat", color: 0xc42828, reward: 1, how: "Open the yard present" },
  { id: "shadyblack", name: "Black shady hat", color: 0x1a1a1a, reward: 1, how: "Buy 100 items from a Common vendor" },
  { id: "clown", name: "Clown wig", color: 0xe85a9a, reward: 2, how: "As Rhea, kill 500 with Thorn Mask" },
  { id: "pilot", name: "Pilot helm", color: 0x8a7a4a, reward: 2, how: "As Wren, kill 1,000 with mines while airborne" },
  { id: "shadyblue", name: "Blue shady hat", color: 0x2a4aaa, reward: 2, how: "Buy 80 items from a Rare vendor" },
  { id: "cheesy", name: "Ration hat", color: 0xd8c44a, reward: 4, how: "As Nox, beat a Tier 3 final with 8 Mold Rations and 1 Coil" },
  { id: "headpot", name: "Steel pot", color: 0xb0b4b8, reward: 4, how: "As Moth, hold 4 Steel Pots in one run" },
  { id: "headset", name: "Headset", color: 0x3a3a42, reward: 4, how: "As Nyx, clear Dust stage 1 with 2 Boss Curses" },
  { id: "iron", name: "Iron helm", color: 0x6a5a4a, reward: 4, how: "As Colt, beat the Yard 3 final with Combat Knife, Officer Saber, Berserker Blade, and Rotor Saw" },
  { id: "kevin", name: "Live Wire cap", color: 0xf0d020, reward: 4, how: "Take 100,000 Live Wire punches" },
  { id: "magic", name: "Signal hat", color: 0x6a3aaa, reward: 4, how: "As Rook, get Flare Launcher, Tesla Coil, and Hemorrhage Bolt to 40" },
  { id: "micro", name: "Microwave helm", color: 0x8a8a90, reward: 4, how: "Blow up 50 microwaves" },
  { id: "shadypink", name: "Pink shady hat", color: 0xd46aaa, reward: 4, how: "Buy 60 items from an Epic vendor" },
  { id: "sheriff", name: "Sheriff hat", color: 0xc4a15a, reward: 4, how: "As Voss, kill a boss or miniboss in under 1 second" },
  { id: "shades", name: "Sunglasses", color: 0x1a1a22, reward: 4, how: "As Ash, finish the Fog Cemetery final in under 60 seconds" },
  { id: "tophat", name: "Top hat", color: 0x141414, reward: 4, how: "Get 100,000 kills on Blackout Yard in one run" },
  { id: "crown", name: "Crown", color: 0xe0c040, reward: 8, how: "Reach rank 100 on every operator" },
  { id: "longhat", name: "Long top hat", color: 0x0c0c0c, reward: 8, how: "Get 300,000 kills on Blackout Yard in one run" },
  { id: "shadygold", name: "Gold shady hat", color: 0xd4b040, reward: 8, how: "Buy 50 items from a Legendary vendor" },
];

const SKIN_COLOR: Record<string, number> = {
  Default: 0x3f4a30,
  Redline: 0xc43a3a,
  Blue: 0x3a6ad4,
  White: 0xd8d4cc,
  "Flare Pink": 0xe88ab0,
  Toxic: 0x6aaa2a,
  Spooky: 0x6a5a88,
  Gold: 0xd4b040,
  Crimson: 0x8f1d1d,
  Obsidian: 0x1a1a22,
  Forest: 0x2a5a28,
  Acid: 0xa8d42a,
  "Ash Rose": 0xe8a0b8,
  Dark: 0x2a2a28,
  Future: 0x4ad4d0,
  Blaze: 0xe06020,
  Fire: 0xd44820,
  Pinstripe: 0x3a4a6a,
  Red: 0xc42828,
  Syndicate: 0x2a2a32,
  Jester: 0x8a2aaa,
  Ice: 0x8ad4e8,
  Light: 0xe8e0c8,
  Bronze: 0xc4a15a,
  Sulphur: 0xd4c020,
  Veteran: 0x8a7a62,
  "Live Wire": 0xf0d020,
  Street: 0x4a3a32,
  "Night Raid": 0x1a1a28,
  Winter: 0xb8d0e0,
  Stim: 0xe07090,
  Earth: 0x6a5030,
  Black: 0x141414,
  Purple: 0x6a3aaa,
  Galaxy: 0x3a2a6a,
  Green: 0x3d9a44,
  Soot: 0x2a2420,
  Scarecrow: 0xb08a3a,
  Burnt: 0x6a3020,
};

type Row = [string, string, string, SkinUnlock | "default"];

const ROWS: Row[] = [
  ["plague", "nox-default", "Default", "default"],
  ["plague", "nox-sus", "Redline", { kind: "kills", n: 15000 }],
  ["plague", "nox-blue", "Blue", { kind: "kills", n: 50000 }],
  ["plague", "nox-white", "White", { kind: "kills", n: 100000 }],
  ["plague", "nox-gum", "Flare Pink", { kind: "speed" }],
  ["plague", "nox-toxic", "Toxic", { kind: "t3final" }],
  ["plague", "nox-spooky", "Spooky", { kind: "crypt", sec: 21 }],
  ["plague", "nox-gold", "Gold", { kind: "rank", n: 100 }],
  ["aegis", "rhea-default", "Default", "default"],
  ["aegis", "rhea-crimson", "Crimson", { kind: "kills", n: 15000 }],
  ["aegis", "rhea-gum", "Flare Pink", { kind: "speed" }],
  ["aegis", "rhea-obsidian", "Obsidian", { kind: "t3final" }],
  ["aegis", "rhea-spooky", "Spooky", { kind: "crypt", sec: 23 }],
  ["aegis", "rhea-gold", "Gold", { kind: "rank", n: 100 }],
  ["bandit", "crow-default", "Default", "default"],
  ["bandit", "crow-forest", "Forest", { kind: "kills", n: 15000 }],
  ["bandit", "crow-white", "White", { kind: "speed" }],
  ["bandit", "crow-crimson", "Crimson", { kind: "t3final" }],
  ["bandit", "crow-spooky", "Spooky", { kind: "crypt", sec: 21 }],
  ["bandit", "crow-gold", "Gold", { kind: "rank", n: 100 }],
  ["glider", "wren-default", "Default", "default"],
  ["glider", "wren-blue", "Blue", { kind: "kills", n: 15000 }],
  ["glider", "wren-acid", "Acid", { kind: "speed" }],
  ["glider", "wren-obsidian", "Obsidian", { kind: "t3final" }],
  ["glider", "wren-spooky", "Spooky", { kind: "crypt", sec: 20 }],
  ["glider", "wren-gold", "Gold", { kind: "rank", n: 100 }],
  ["marksman", "lang-default", "Default", "default"],
  ["marksman", "lang-blue", "Blue", { kind: "kills", n: 15000 }],
  ["marksman", "lang-obsidian", "Obsidian", { kind: "speed" }],
  ["marksman", "lang-sakura", "Ash Rose", { kind: "t3final" }],
  ["marksman", "lang-spooky", "Spooky", { kind: "crypt", sec: 22 }],
  ["marksman", "lang-gold", "Gold", { kind: "rank", n: 100 }],
  ["sparks", "voss-default", "Default", "default"],
  ["sparks", "voss-dark", "Dark", { kind: "kills", n: 15000 }],
  ["sparks", "voss-future", "Future", { kind: "speed" }],
  ["sparks", "voss-blaze", "Blaze", { kind: "t3final" }],
  ["sparks", "voss-spooky", "Spooky", { kind: "crypt", sec: 21 }],
  ["sparks", "voss-gold", "Gold", { kind: "rank", n: 100 }],
  ["sprint", "ash-default", "Default", "default"],
  ["sprint", "ash-dark", "Dark", { kind: "kills", n: 15000 }],
  ["sprint", "ash-acid", "Acid", { kind: "speed" }],
  ["sprint", "ash-fire", "Fire", { kind: "t3final" }],
  ["sprint", "ash-spooky", "Spooky", { kind: "crypt", sec: 18 }],
  ["sprint", "ash-gold", "Gold", { kind: "rank", n: 100 }],
  ["gambler", "pike-default", "Default", "default"],
  ["gambler", "pike-attorney", "Pinstripe", { kind: "kills", n: 15000 }],
  ["gambler", "pike-red", "Red", { kind: "kills", n: 50000 }],
  ["gambler", "pike-yakuza", "Syndicate", { kind: "speed" }],
  ["gambler", "pike-jester", "Jester", { kind: "t3final" }],
  ["gambler", "pike-spooky", "Spooky", { kind: "crypt", sec: 21 }],
  ["gambler", "pike-gold", "Gold", { kind: "rank", n: 100 }],
  ["scout", "rook-default", "Default", "default"],
  ["scout", "rook-ice", "Ice", { kind: "kills", n: 15000 }],
  ["scout", "rook-light", "Light", { kind: "speed" }],
  ["scout", "rook-dark", "Dark", { kind: "t3final" }],
  ["scout", "rook-spooky", "Spooky", { kind: "crypt", sec: 22 }],
  ["scout", "rook-gold", "Gold", { kind: "rank", n: 100 }],
  ["flex", "titan-default", "Default", "default"],
  ["flex", "titan-giga", "Bronze", { kind: "kills", n: 15000 }],
  ["flex", "titan-zesty", "Sulphur", { kind: "speed" }],
  ["flex", "titan-grandpa", "Veteran", { kind: "t3final" }],
  ["flex", "titan-spooky", "Spooky", { kind: "crypt", sec: 22 }],
  ["flex", "titan-gold", "Gold", { kind: "rank", n: 100 }],
  ["flex", "titan-kevin", "Live Wire", { kind: "kevin" }],
  ["climber", "juno-default", "Default", "default"],
  ["climber", "juno-ice", "Ice", { kind: "kills", n: 15000 }],
  ["climber", "juno-street", "Street", { kind: "speed" }],
  ["climber", "juno-fire", "Fire", { kind: "t3final" }],
  ["climber", "juno-spooky", "Spooky", { kind: "crypt", sec: 18 }],
  ["climber", "juno-gold", "Gold", { kind: "rank", n: 100 }],
  ["shade", "nyx-default", "Default", "default"],
  ["shade", "nyx-crimson", "Crimson", { kind: "kills", n: 15000 }],
  ["shade", "nyx-shinobi", "Night Raid", { kind: "speed" }],
  ["shade", "nyx-white", "White", { kind: "t3final" }],
  ["shade", "nyx-spooky", "Spooky", { kind: "crypt", sec: 20 }],
  ["shade", "nyx-gold", "Gold", { kind: "rank", n: 100 }],
  ["frost", "ilya-default", "Default", "default"],
  ["frost", "ilya-winter", "Winter", { kind: "kills", n: 15000 }],
  ["frost", "ilya-gum", "Flare Pink", { kind: "speed" }],
  ["frost", "ilya-juice", "Stim", { kind: "t3final" }],
  ["frost", "ilya-spooky", "Spooky", { kind: "crypt", sec: 19 }],
  ["frost", "ilya-gold", "Gold", { kind: "rank", n: 100 }],
  ["brute", "brakk-default", "Default", "default"],
  ["brute", "brakk-earth", "Earth", { kind: "kills", n: 15000 }],
  ["brute", "brakk-winter", "Winter", { kind: "speed" }],
  ["brute", "brakk-red", "Red", { kind: "t3final" }],
  ["brute", "brakk-spooky", "Spooky", { kind: "crypt", sec: 23 }],
  ["brute", "brakk-gold", "Gold", { kind: "rank", n: 100 }],
  ["reaper", "moth-default", "Default", "default"],
  ["reaper", "moth-black", "Black", { kind: "kills", n: 15000 }],
  ["reaper", "moth-acid", "Acid", { kind: "kills", n: 500000 }],
  ["reaper", "moth-purple", "Purple", { kind: "speed" }],
  ["reaper", "moth-red", "Red", { kind: "t3final" }],
  ["reaper", "moth-spooky", "Spooky", { kind: "crypt", sec: 19 }],
  ["reaper", "moth-gold", "Gold", { kind: "rank", n: 100 }],
  ["broker", "keene-default", "Default", "default"],
  ["broker", "keene-blue", "Blue", { kind: "kills", n: 15000 }],
  ["broker", "keene-gum", "Flare Pink", { kind: "speed" }],
  ["broker", "keene-black", "Black", { kind: "t3final" }],
  ["broker", "keene-spooky", "Spooky", { kind: "crypt", sec: 21 }],
  ["broker", "keene-gold", "Gold", { kind: "rank", n: 100 }],
  ["hex", "marrow-default", "Default", "default"],
  ["hex", "marrow-blue", "Blue", { kind: "kills", n: 15000 }],
  ["hex", "marrow-galaxy", "Galaxy", { kind: "speed" }],
  ["hex", "marrow-toxic", "Toxic", { kind: "t3final" }],
  ["hex", "marrow-spooky", "Spooky", { kind: "crypt", sec: 24 }],
  ["hex", "marrow-gold", "Gold", { kind: "rank", n: 100 }],
  ["warden", "holt-default", "Default", "default"],
  ["warden", "holt-black", "Black", { kind: "kills", n: 15000 }],
  ["warden", "holt-white", "White", { kind: "speed" }],
  ["warden", "holt-fire", "Fire", { kind: "t3final" }],
  ["warden", "holt-spooky", "Spooky", { kind: "crypt", sec: 24 }],
  ["warden", "holt-gold", "Gold", { kind: "rank", n: 100 }],
  ["void", "quill-default", "Default", "default"],
  ["void", "quill-green", "Green", { kind: "kills", n: 15000 }],
  ["void", "quill-dark", "Dark", { kind: "speed" }],
  ["void", "quill-red", "Red", { kind: "t3final" }],
  ["void", "quill-spooky", "Spooky", { kind: "crypt", sec: 24 }],
  ["void", "quill-gold", "Gold", { kind: "rank", n: 100 }],
  ["arc", "zip-default", "Default", "default"],
  ["arc", "zip-edgy", "Soot", { kind: "kills", n: 15000 }],
  ["arc", "zip-red", "Red", { kind: "kills", n: 50000 }],
  ["arc", "zip-sakura", "Ash Rose", { kind: "kills", n: 100000 }],
  ["arc", "zip-galaxy", "Galaxy", { kind: "speed" }],
  ["arc", "zip-future", "Future", { kind: "t3final" }],
  ["arc", "zip-spooky", "Spooky", { kind: "crypt", sec: 16 }],
  ["arc", "zip-gold", "Gold", { kind: "rank", n: 100 }],
  ["leech", "sable-default", "Default", "default"],
  ["leech", "sable-dark", "Dark", { kind: "kills", n: 15000 }],
  ["leech", "sable-scarecrow", "Scarecrow", { kind: "speed" }],
  ["leech", "sable-burnt", "Burnt", { kind: "t3final" }],
  ["leech", "sable-spooky", "Spooky", { kind: "crypt", sec: 22 }],
  ["leech", "sable-gold", "Gold", { kind: "rank", n: 100 }],
];

export const uniformColors:Record<string,number> = {
  scout:0x3f4a30, warden:0x394e6d, gambler:0x582339, sparks:0xb37238, broker:0x416745,
  hex:0x692a24, shade:0x29233d, leech:0xc4bda8, brute:0x774832, flex:0x893323,
  sprint:0xd25432, void:0x513771, frost:0xb4d0dc, plague:0xb1a035, aegis:0x3b5961,
  bandit:0x392c24, glider:0x477f96, marksman:0x687044, climber:0xb55220, reaper:0x303437, arc:0x247975,
};

export const SKINS: SkinDef[] = ROWS.map(([charId, id, name, unlock]) => ({
  id,
  charId,
  name,
  color: unlock === "default" ? uniformColors[charId] : SKIN_COLOR[name] ?? 0x3f4a30,
  unlock,
}));

export const HAT_BY_ID = Object.fromEntries(HATS.map((h) => [h.id, h]));
export const SKIN_BY_ID = Object.fromEntries(SKINS.map((s) => [s.id, s]));
export const SKIN_QUESTS = SKINS.filter((s) => s.unlock !== "default");

export const TRACKS = [
  { id: "static", name: "Static Yard" },
  { id: "dust", name: "Dust Relay" },
  { id: "fog", name: "Fog Cemetery" },
  { id: "swarm", name: "Final Swarm" },
] as const;

export const BUY_CHARS: Record<string, number> = {
  gambler: 35,
  sparks: 20,
  broker: 20,
  hex: 35,
  leech: 20,
  brute: 12,
  flex: 12,
  sprint: 12,
  aegis: 20,
  reaper: 35,
};

export function rankFromXp(xp: number): number {
  return Math.min(999, Math.floor(xp / 2000));
}
