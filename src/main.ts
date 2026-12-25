import "./style.css";
import { CHALLENGES } from "./data/challenges";
import { CHARACTERS } from "./data/characters";
import { ITEM_BY_ID, ITEMS } from "./data/items";
import { MAPS, type MapId } from "./data/maps";
import { BUY_CHARS, HATS, SKINS, TRACKS, type SkinUnlock } from "./data/cosmetics";
import { QUESTS, SHOP } from "./data/quests";
import { TOME_BY_ID } from "./data/tomes";
import { WEAPON_BY_ID } from "./data/weapons";
import { finalStat, xpToNext } from "./math";
import {
  banishChest,
  banishOffer,
  buyVendor,
  closeOverlay,
  endRun,
  pickOffer,
  pickStat,
  refreshOffers,
  skipOffer,
  startRun,
  step,
  tryUse,
  acceptBalance,
  type Input,
} from "./sim/game";
import type { GameState } from "./sim/types";
import { buyReadyChar, CHAR_NEED, completeQuest, hasUnlock, loadSave, rankOf, skinUnlocked, writeSave, type SaveData } from "./save";
import { View } from "./render";

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const hud = document.querySelector<HTMLDivElement>("#hud")!;
const view = new View(canvas);
let save: SaveData = loadSave();
let game: GameState | null = null;
let mapId: MapId = "yard";
let tier: 1 | 2 | 3 = 1;
let charId = "scout";
let challengeId: string | null = null;
let clock = new URLSearchParams(location.search).has("fast") ? 8 : 1;
function questFor(unlock: string): string {
  return QUESTS.find((q) => q.unlock === unlock)?.name ?? unlock;
}

function skinHow(unlock: SkinUnlock): string {
  if (unlock.kind === "kills") return `Kill ${unlock.n.toLocaleString()} enemies`;
  if (unlock.kind === "speed") return "Kill the first stage boss in under 6 minutes";
  if (unlock.kind === "t3final") return "Win a Tier 3 final boss fight";
  if (unlock.kind === "crypt") return `Finish the first Fog crypt in under ${unlock.sec} seconds`;
  if (unlock.kind === "rank") return `Reach rank ${unlock.n}`;
  return "As Titan, kill the Yard Tier 3 final boss within 60 seconds while wearing the Live Wire cap";
}

function charNeedText(id: string): string {
  const needs = CHAR_NEED[id] ?? [];
  if (!needs.length) return "";
  const names = needs.map((need) =>
    need.startsWith("wep:") ? WEAPON_BY_ID[need.slice(4)]?.name ?? need : TOME_BY_ID[need.slice(5)]?.name ?? need,
  );
  return ` Own ${names.join(" and ")}.`;
}

let ended = false;
let overlayPainted = "none";

const input: Input = { mx: 0, mz: 0, jump: false, slam: false, flex: false };
const keys = new Set<string>();

function menu(): void {
  game = null;
  ended = false;
  overlayPainted = "none";
  hud.innerHTML = `
    <div class="panel menu">
      <h1>DEAD FREQUENCY</h1>
      <p class="muted">Move. Jump. Weapons fire alone. Spend gold. Leave the swarm when you choose.</p>
      <div class="row scroll" id="chars"></div>
      <div class="row" id="maps"></div>
      <div class="row">
        <button class="card" data-tier="1">Tier 1 · 1 stage</button>
        <button class="card" data-tier="2">Tier 2 · 2 stages</button>
        <button class="card" data-tier="3">Tier 3 · 3 stages</button>
      </div>
      <div class="row scroll" id="chals"></div>
      <p class="muted">Silver ${Math.floor(save.silver)} · Quests ${save.quests.length}/${QUESTS.length} · Challenges ${save.challenges} · Runs ${save.runs} · Rank ${rankOf(save, charId)}</p>
      <div class="row">
        <button class="card" id="go">Deploy</button>
        <button class="card" id="shop">Armory</button>
        <button class="card" id="locker">Locker</button>
        <button class="card" id="quests">Quests</button>
      </div>
    </div>`;
  const chars = hud.querySelector("#chars")!;
  for (const c of CHARACTERS) {
    const locked = c.unlock !== "default" && !save.unlocks.includes(`char:${c.id}`);
    const ready = save.unlocks.includes(`ready:${c.id}`) && locked;
    const b = document.createElement("button");
    b.className = "card" + (c.id === charId ? " sel" : "");
    b.textContent = ready
      ? `${c.name} buy`
      : locked
        ? `${c.name} locked. ${questFor(`char:${c.id}`)}.${charNeedText(c.id)}${BUY_CHARS[c.id] ? " Then buy." : ""}`
        : `${c.name} r${rankOf(save, c.id)}`;
    b.disabled = locked && !ready;
    b.onclick = () => {
      if (ready) {
        armory();
        return;
      }
      charId = c.id;
      menu();
    };
    chars.append(b);
  }
  const maps = hud.querySelector("#maps")!;
  for (const m of MAPS) {
    const locked = m.unlock !== "default" && !save.unlocks.includes(`map:${m.id}`);
    const b = document.createElement("button");
    b.className = "card" + (m.id === mapId ? " sel" : "");
    b.textContent = locked ? `${m.name} locked. ${questFor(`map:${m.id}`)}` : m.name;
    b.disabled = locked;
    b.onclick = () => {
      mapId = m.id;
      challengeId = null;
      menu();
    };
    maps.append(b);
  }
  hud.querySelectorAll("[data-tier]").forEach((el) => {
    const b = el as HTMLButtonElement;
    if (Number(b.dataset.tier) === tier) b.classList.add("sel");
    b.onclick = () => {
      tier = Number(b.dataset.tier) as 1 | 2 | 3;
      challengeId = null;
      menu();
    };
  });
  const chals = hud.querySelector("#chals")!;
  const none = document.createElement("button");
  none.className = "card" + (!challengeId ? " sel" : "");
  none.textContent = "Standard run";
  none.onclick = () => {
    challengeId = null;
    menu();
  };
  chals.append(none);
  for (const c of CHALLENGES.filter((row) => row.map === mapId && (mapId === "fog" || row.tier === tier))) {
    const locked = save.challenges < c.needs || (c.prev !== "" && (save.counters[c.prev] ?? 0) < 1);
    const b = document.createElement("button");
    b.className = "card" + (c.id === challengeId ? " sel" : "");
    b.textContent = locked
      ? `${c.name} locked. ${c.prev ? `Finish ${CHALLENGES.find((row) => row.id === c.prev)?.name ?? c.prev} first` : `Finish ${c.needs} challenge${c.needs === 1 ? "" : "s"}`}`
      : `${c.name} ×${c.bonus}`;
    b.disabled = locked;
    b.onclick = () => {
      challengeId = c.id;
      menu();
    };
    chals.append(b);
  }
  hud.querySelector("#go")!.addEventListener("click", deploy);
  hud.querySelector("#shop")!.addEventListener("click", armory);
  hud.querySelector("#locker")!.addEventListener("click", locker);
  hud.querySelector("#quests")!.addEventListener("click", quests);
}

function quests(): void {
  hud.innerHTML = `<div class="panel quests"><h2>Quests</h2><p class="muted">${save.quests.length}/${QUESTS.length} done</p><div class="row scroll" id="list"></div><button class="card" id="back">Back</button></div>`;
  const root = hud.querySelector("#list")!;
  for (const q of QUESTS) {
    const done = save.quests.includes(q.id);
    const b = document.createElement("button");
    b.className = "card" + (done ? " sel" : "");
    b.textContent = done ? `${q.name} done` : q.name;
    b.disabled = true;
    root.append(b);
  }
  hud.querySelector("#back")!.addEventListener("click", menu);
}

function armory(): void {
  hud.innerHTML = `<div class="panel"><h2>Armory</h2><p class="muted">Silver ${Math.floor(save.silver)}</p><div class="row" id="shop"></div><button class="card" id="back">Back</button></div>`;
  const root = hud.querySelector("#shop")!;
  for (const item of SHOP) {
    const lvl = save.shop[item.id] ?? 0;
    const price = item.prices[lvl];
    const b = document.createElement("button");
    b.className = "card";
    const gated = Boolean(item.unlockQuests[lvl] && save.quests.length < item.unlockQuests[lvl]);
    const shopLocked =
      (item.id === "toggler" && !hasUnlock(save, "shop:toggler") && save.purchased < 40) ||
      (item.id === "boombox" && !hasUnlock(save, "shop:boombox"));
    if (shopLocked) {
      b.textContent = item.id === "toggler" ? "Toggler locked. Purchase 40 unlocks" : "Boombox locked. Activate every Blackout Yard boombox";
    } else if (price == null) b.textContent = `${item.name} max`;
    else if (gated) b.textContent = `${item.name} locked. Finish ${item.unlockQuests[lvl]} quests`;
    else b.textContent = `${item.name} ${price}`;
    b.disabled = shopLocked || gated || price == null;
    b.onclick = () => {
      if (price == null || save.silver < price || gated) return;
      save.silver -= price;
      save.shop[item.id] = lvl + 1;
      save.purchased++;
      if (save.purchased >= 40) completeQuest(save, "q-shop-toggler");
      writeSave(save);
      armory();
    };
    root.append(b);
    if (item.refund && lvl > 0) {
      const back = document.createElement("button");
      back.className = "card";
      back.textContent = `Refund ${item.name}`;
      back.onclick = () => {
        const paid = item.prices[lvl - 1] ?? 0;
        save.shop[item.id] = lvl - 1;
        save.silver += paid;
        save.purchased = Math.max(0, save.purchased - 1);
        writeSave(save);
        armory();
      };
      root.append(back);
    }
  }
  for (const c of CHARACTERS) {
    if (!hasUnlock(save, `ready:${c.id}`) || hasUnlock(save, `char:${c.id}`)) continue;
    const price = { gambler: 35, sparks: 20, broker: 20, hex: 35, leech: 20, brute: 12, flex: 12, sprint: 12, aegis: 20, reaper: 35 }[c.id] ?? 20;
    const b = document.createElement("button");
    b.className = "card";
    b.textContent = `Buy ${c.name} ${price}`;
    b.onclick = () => {
      if (!buyReadyChar(save, c.id)) return;
      writeSave(save);
      armory();
    };
    root.append(b);
  }
  if ((save.shop.boombox ?? 0) > 0) {
    const tracks = document.createElement("div");
    tracks.className = "row scroll";
    for (const t of TRACKS) {
      const b = document.createElement("button");
      b.className = "card" + (save.music === t.id ? " sel" : "");
      b.textContent = t.name;
      b.onclick = () => {
        save.music = t.id;
        writeSave(save);
        playTrack(save.music);
        armory();
      };
      tracks.append(b);
    }
    hud.querySelector(".panel")!.insertBefore(tracks, hud.querySelector("#back"));
  }
  hud.querySelector("#back")!.addEventListener("click", menu);
  if ((save.shop.toggler ?? 0) > 0) {
    const filt = document.createElement("div");
    filt.className = "row scroll";
    for (const item of ITEMS) {
      const b = document.createElement("button");
      b.className = "card" + (save.disabledItems.includes(item.id) ? "" : " sel");
      b.textContent = save.disabledItems.includes(item.id) ? `${item.name} off` : item.name;
      b.onclick = () => {
        if (save.disabledItems.includes(item.id)) save.disabledItems = save.disabledItems.filter((id) => id !== item.id);
        else save.disabledItems.push(item.id);
        writeSave(save);
        armory();
      };
      filt.append(b);
    }
    hud.querySelector(".panel")!.insertBefore(filt, hud.querySelector("#back"));
  }
}

function locker(): void {
  hud.innerHTML = `<div class="panel menu locker"><h2>Locker</h2><p class="muted">${CHARACTERS.find((c) => c.id === charId)?.name}</p><div class="row scroll" id="hats"></div><div class="row scroll" id="skins"></div><button class="card" id="back">Back</button></div>`;
  const hats = hud.querySelector("#hats")!;
  const none = document.createElement("button");
  none.className = "card" + (!save.hat ? " sel" : "");
  none.textContent = "No hat";
  none.onclick = () => {
    save.hat = "";
    writeSave(save);
    locker();
  };
  hats.append(none);
  for (const h of HATS) {
    const locked = !hasUnlock(save, `hat:${h.id}`);
    const b = document.createElement("button");
    b.className = "card" + (save.hat === h.id ? " sel" : "");
    b.textContent = locked ? `${h.name} locked. ${h.how}` : h.name;
    b.disabled = locked;
    b.onclick = () => {
      save.hat = h.id;
      writeSave(save);
      locker();
    };
    hats.append(b);
  }
  const skins = hud.querySelector("#skins")!;
  for (const s of SKINS.filter((row) => row.charId === charId)) {
    const locked = !skinUnlocked(save, s.id);
    const b = document.createElement("button");
    b.className = "card" + (save.skins[charId] === s.id ? " sel" : "");
    b.textContent = locked ? `${s.name} locked. ${s.unlock === "default" ? "" : skinHow(s.unlock)}` : s.name;
    b.disabled = locked;
    b.onclick = () => {
      save.skins[charId] = s.id;
      writeSave(save);
      locker();
    };
    skins.append(b);
  }
  hud.querySelector("#back")!.addEventListener("click", menu);
}

let audio: AudioContext | null = null;
let drone: OscillatorNode | null = null;
function playTrack(id: string): void {
  if (!audio) audio = new AudioContext();
  drone?.stop();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const freq = id === "dust" ? 92 : id === "fog" ? 74 : id === "swarm" ? 110 : 82;
  osc.type = "sawtooth";
  osc.frequency.value = freq;
  gain.gain.value = 0.03;
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start();
  drone = osc;
}

function deploy(): void {
  const ch = CHARACTERS.find((c) => c.id === charId);
  if (!ch || (ch.unlock !== "default" && !hasUnlock(save, `char:${charId}`))) return;
  game = startRun({ map: mapId, tier: mapId === "fog" ? 3 : tier, charId, save, clock, challenge: challengeId });
  const skin = SKINS.find((s) => s.id === save.skins[charId]);
  const hat = HATS.find((h) => h.id === save.hat);
  view.dress(skin?.color ?? 0x3f4a30, hat?.color ?? 0);
  view.buildMap(game);
  if ((save.shop.boombox ?? 0) > 0) playTrack(save.music);
  paintHud();
}

function paintHud(): void {
  if (!game) return;
  hud.innerHTML = `
    <div class="top">
      <div>
        <div id="who"></div>
        <div class="bar"><i id="hpfill"></i></div>
        <div class="bar xp"><i id="xpfill"></i></div>
      </div>
      <div class="rightstat">
        <div id="clock"></div>
        <div id="kills"></div>
        <div id="diff"></div>
        <canvas id="minimap" width="96" height="96"></canvas>
      </div>
    </div>
    <div class="stick" id="stick"><div class="knob" id="knob"></div></div>
    <button class="jump" id="jump">JUMP</button>
    <button class="use" id="use">USE</button>
    <button class="slam" id="slam">SLAM</button>
    <button class="flex" id="flex">FLEX</button>
    <div id="over"></div>`;
  bindStick();
  hud.querySelector("#jump")!.addEventListener("pointerdown", () => (input.jump = true));
  hud.querySelector("#slam")!.addEventListener("pointerdown", () => (input.slam = true));
  const flexBtn = hud.querySelector("#flex") as HTMLButtonElement;
  flexBtn.style.display = game.charId === "flex" ? "" : "none";
  flexBtn.addEventListener("pointerdown", () => (input.flex = true));
  hud.querySelector("#use")!.addEventListener("click", () => {
    if (!game) return;
    tryUse(game, save);
    writeSave(save);
  });
  overlayPainted = "none";
  refreshHud();
}

function drawMinimap(g: GameState): void {
  const canvas = hud.querySelector("#minimap") as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const span = g.inVault ? 16 : 90;
  const to = (x: number, z: number) => [((x + span) / (span * 2)) * 96, ((z + span) / (span * 2)) * 96] as const;
  ctx.clearRect(0, 0, 96, 96);
  ctx.fillStyle = "#1a1610";
  ctx.fillRect(0, 0, 96, 96);
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    const [x, z] = to(e.x, e.z);
    ctx.fillStyle = e.kind === "frog" ? "#7dcc4a" : e.boss || e.miniboss ? "#e05040" : "#b4c48a";
    ctx.fillRect(x - 1.5, z - 1.5, e.kind === "frog" ? 4 : 3, e.kind === "frog" ? 4 : 3);
  }
  const [px, pz] = to(g.px, g.pz);
  ctx.fillStyle = "#c4a15a";
  ctx.fillRect(px - 2, pz - 2, 4, 4);
}

function refreshHud(): void {
  if (!game) return;
  const g = game;
  const hp = Math.max(0, g.hp);
  const max = finalStat("maxHp", g.stats.maxHp);
  const timer = g.phase === "swarm" || g.phase === "bossmap" ? g.swarmT : Math.max(0, g.stageT);
  const who = hud.querySelector("#who");
  if (who) who.textContent = `${CHARACTERS.find((c) => c.id === g.charId)?.name} · LV ${g.level} · ST ${g.stage}`;
  const hpfill = hud.querySelector("#hpfill") as HTMLElement | null;
  if (hpfill) hpfill.style.width = `${(hp / max) * 100}%`;
  const xpfill = hud.querySelector("#xpfill") as HTMLElement | null;
  if (xpfill) xpfill.style.width = `${Math.min(100, (g.xp / xpToNext(g.level)) * 100)}%`;
  const clockEl = hud.querySelector("#clock");
  if (clockEl) clockEl.textContent = `${g.inVault && g.phase !== "bossmap" ? "CRYPT" : g.phase.toUpperCase()} ${format(g.inVault && g.phase !== "bossmap" ? g.cryptT : timer)}`;
  const kills = hud.querySelector("#kills");
  if (kills) kills.textContent = `KILLS ${g.kills} · GOLD ${Math.floor(g.gold)}`;
  const diff = hud.querySelector("#diff");
  if (diff) diff.textContent = `DIFF ${Math.round(finalStat("difficulty", g.stats.difficulty) * 100)}%`;
  hud.classList.toggle("busy", g.overlay.kind !== "none");
  drawMinimap(g);
  if (g.overlay.kind !== overlayPainted) {
    overlayPainted = g.overlay.kind;
    paintOverlay();
  }
}

function format(t: number): string {
  const s = Math.floor(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function paintOverlay(): void {
  if (!game) return;
  const g = game;
  const root = hud.querySelector("#over");
  if (!root) return;
  if (g.overlay.kind === "none") {
    root.innerHTML = "";
    return;
  }
  if (g.overlay.kind === "level") {
    root.innerHTML = `<div class="panel"><h2>Level ${g.level}</h2><div class="row" id="offers"></div>
      <div class="row"><button class="card" id="rf">Refresh</button><button class="card" id="sk">Skip</button></div></div>`;
    g.overlay.offers.forEach((o, i) => {
      const name =
        o.kind === "newWeapon" || o.kind === "weapon" ? WEAPON_BY_ID[o.id]?.name : TOME_BY_ID[o.id]?.name;
      const b = document.createElement("button");
      b.className = "card";
      b.innerHTML = `<b>${name}</b><div class="muted">${o.kind} · ${o.rarity}</div>`;
      b.onclick = () => {
        pickOffer(g, i, save);
        writeSave(save);
        overlayPainted = "force";
        refreshHud();
      };
      const ban = document.createElement("button");
      ban.className = "card";
      ban.textContent = "Banish";
      const banLeft = (save.shop.banish ?? 0) + (save.runs >= 9 ? 1 : 0) - g.banishUsed;
      ban.disabled = banLeft <= 0;
      if (banLeft <= 0) ban.textContent = "Banish locked";
      ban.onclick = (ev) => {
        ev.stopPropagation();
        banishOffer(g, i, save);
        overlayPainted = "force";
        refreshHud();
      };
      const wrap = document.createElement("div");
      wrap.append(b, ban);
      root.querySelector("#offers")!.append(wrap);
    });
    const rf = root.querySelector("#rf") as HTMLButtonElement;
    const sk = root.querySelector("#sk") as HTMLButtonElement;
    const rfLeft = (save.shop.refresh ?? 0) + (save.runs >= 6 ? 1 : 0) - g.refreshUsed;
    const skLeft = (save.shop.skip ?? 0) + (save.runs >= 3 ? 1 : 0) - g.skipUsed;
    rf.disabled = rfLeft <= 0;
    sk.disabled = skLeft <= 0;
    rf.textContent = rfLeft <= 0 ? "Refresh locked" : "Refresh";
    sk.textContent = skLeft <= 0 ? "Skip locked" : "Skip";
    rf.addEventListener("click", () => {
      refreshOffers(g, save);
      overlayPainted = "force";
      refreshHud();
    });
    sk.addEventListener("click", () => {
      skipOffer(g, save);
      overlayPainted = "force";
      refreshHud();
    });
  } else if (g.overlay.kind === "chest" || g.overlay.kind === "item") {
    const item = ITEM_BY_ID[g.overlay.item];
    root.innerHTML = `<div class="panel"><h2>${item?.name ?? g.overlay.item}</h2><p class="muted">${g.overlay.kind === "chest" ? g.overlay.rarity : "item"}</p><button class="card" id="ok">Take</button></div>`;
    root.querySelector("#ok")!.addEventListener("click", () => {
      closeOverlay(g, save);
      writeSave(save);
      overlayPainted = "force";
      refreshHud();
    });
    if (g.overlay.kind === "chest") {
      const ban = document.createElement("button");
      ban.className = "card";
      const banLeft = (save.shop.banish ?? 0) + (save.runs >= 9 ? 1 : 0) - g.banishUsed;
      ban.textContent = banLeft <= 0 ? "Banish locked" : "Banish";
      ban.disabled = banLeft <= 0;
      ban.onclick = () => {
        if (banLeft <= 0) return;
        banishChest(g, save);
        overlayPainted = "force";
        refreshHud();
      };
      root.querySelector(".panel")!.append(ban);
    }
  } else if (g.overlay.kind === "stats") {
    root.innerHTML = `<div class="panel"><h2>Charge reward</h2><div class="row" id="st"></div></div>`;
    g.overlay.offers.forEach((o, i) => {
      const b = document.createElement("button");
      b.className = "card";
      b.textContent = `${o.stat} · ${o.rarity}`;
      b.onclick = () => {
        pickStat(g, i);
        overlayPainted = "force";
        refreshHud();
      };
      root.querySelector("#st")!.append(b);
    });
  } else if (g.overlay.kind === "balance") {
    root.innerHTML = `<div class="panel"><h2>Balance trade</h2><p>${g.overlay.trade.up} ×2, ${g.overlay.trade.down} ×0.5</p><button class="card" id="ok">Accept</button><button class="card" id="no">Leave</button></div>`;
    root.querySelector("#ok")!.addEventListener("click", () => {
      acceptBalance(g);
      overlayPainted = "force";
      refreshHud();
    });
    root.querySelector("#no")!.addEventListener("click", () => {
      g.overlay = { kind: "none" };
      overlayPainted = "force";
      refreshHud();
    });
  } else if (g.overlay.kind === "vendor") {
    root.innerHTML = `<div class="panel"><h2>Black market</h2><div class="row" id="vd"></div><button class="card" id="ok">Leave</button></div>`;
    g.overlay.stock.forEach((s) => {
      const b = document.createElement("button");
      b.className = "card";
      b.textContent = `${ITEM_BY_ID[s.id]?.name} ${s.price}`;
      b.onclick = () => {
        buyVendor(g, s.id, s.price, save);
        overlayPainted = "force";
        refreshHud();
      };
      root.querySelector("#vd")!.append(b);
    });
    root.querySelector("#ok")!.addEventListener("click", () => {
      closeOverlay(g, save);
      overlayPainted = "force";
      refreshHud();
    });
  } else if (g.overlay.kind === "dead" || g.overlay.kind === "won") {
    if (!ended) {
      ended = true;
      endRun(g, save);
      writeSave(save);
    }
    root.innerHTML = `<div class="panel"><h2>${g.overlay.kind === "won" ? "Extracted" : "Overrun"}</h2><p>Kills ${g.kills}</p><button class="card" id="ok">Return</button></div>`;
    root.querySelector("#ok")!.addEventListener("click", menu);
  }
}

function bindStick(): void {
  const stick = hud.querySelector<HTMLDivElement>("#stick");
  const knob = hud.querySelector<HTMLDivElement>("#knob");
  if (!stick || !knob) return;
  const set = (cx: number, cy: number) => {
    const r = stick.getBoundingClientRect();
    let x = cx - (r.left + r.width / 2);
    let y = cy - (r.top + r.height / 2);
    const len = Math.hypot(x, y) || 1;
    const max = 40;
    if (len > max) {
      x = (x / len) * max;
      y = (y / len) * max;
    }
    knob.style.left = `${37 + x}px`;
    knob.style.top = `${37 + y}px`;
    input.mx = x / max;
    input.mz = y / max;
  };
  const end = () => {
    input.mx = 0;
    input.mz = 0;
    knob.style.left = "37px";
    knob.style.top = "37px";
  };
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId);
    set(e.clientX, e.clientY);
  };
  stick.onpointermove = (e) => {
    if (stick.hasPointerCapture(e.pointerId)) set(e.clientX, e.clientY);
  };
  stick.onpointerup = end;
  stick.onpointercancel = end;
}

window.addEventListener("keydown", (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key === " ") input.jump = true;
  if (e.key.toLowerCase() === "e" && game) {
    tryUse(game, save);
    writeSave(save);
  }
  if (e.key.toLowerCase() === "f") input.flex = true;
  if (e.key === "Shift") input.slam = true;
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("pagehide", () => writeSave(save));
window.addEventListener("beforeunload", () => writeSave(save));

let last = performance.now();
let hudTick = 0;
let savedQuests = save.quests.length;
let savedUnlocks = save.unlocks.length;
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game) {
    let mx = input.mx;
    let mz = input.mz;
    if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
    if (keys.has("d") || keys.has("arrowright")) mx += 1;
    if (keys.has("w") || keys.has("arrowup")) mz -= 1;
    if (keys.has("s") || keys.has("arrowdown")) mz += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const forward = -mz;
    const cam = game.yaw;
    const fx = Math.sin(cam);
    const fz = Math.cos(cam);
    const rx = Math.cos(cam);
    const rz = -Math.sin(cam);
    const wx = mx * rx + forward * fx;
    const wz = mx * rz + forward * fz;
    step(game, { mx: wx, mz: wz, jump: input.jump, slam: input.slam, flex: input.flex }, dt, save);
    input.jump = false;
    input.slam = false;
    input.flex = false;
    view.sync(game);
    hudTick += dt;
    if (hudTick > 0.12) {
      hudTick = 0;
      refreshHud();
      if (save.quests.length !== savedQuests || save.unlocks.length !== savedUnlocks) {
        savedQuests = save.quests.length;
        savedUnlocks = save.unlocks.length;
        writeSave(save);
      }
    }
  }
  requestAnimationFrame(loop);
}

(window as unknown as { __df: () => { game: GameState | null; save: SaveData; ready: boolean } }).__df = () => ({
  game,
  save,
  ready: view.ready,
});

menu();
requestAnimationFrame(loop);
