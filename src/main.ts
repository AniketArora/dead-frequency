import "./style.css";
import { CHALLENGES } from "./data/challenges";
import { CHARACTERS } from "./data/characters";
import { ITEM_BY_ID, ITEMS } from "./data/items";
import { MAPS, type MapId } from "./data/maps";
import { QUESTS, SHOP } from "./data/quests";
import { TOME_BY_ID } from "./data/tomes";
import { WEAPON_BY_ID } from "./data/weapons";
import { finalStat, xpToNext } from "./math";
import {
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
import { loadSave, writeSave, type SaveData } from "./save";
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
      <p class="muted">Silver ${Math.floor(save.silver)} · Quests ${save.quests.length}/${QUESTS.length} · Challenges ${save.challenges} · Runs ${save.runs}</p>
      <div class="row">
        <button class="card" id="go">Deploy</button>
        <button class="card" id="shop">Armory</button>
      </div>
    </div>`;
  const chars = hud.querySelector("#chars")!;
  for (const c of CHARACTERS) {
    const locked = c.unlock !== "default" && !save.unlocks.includes(`char:${c.id}`);
    const b = document.createElement("button");
    b.className = "card" + (c.id === charId ? " sel" : "");
    b.textContent = locked ? `${c.name} locked` : c.name;
    b.disabled = locked;
    b.onclick = () => {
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
    b.textContent = locked ? `${m.name} locked` : m.name;
    b.disabled = locked;
    b.onclick = () => {
      mapId = m.id;
      menu();
    };
    maps.append(b);
  }
  hud.querySelectorAll("[data-tier]").forEach((el) => {
    const b = el as HTMLButtonElement;
    if (Number(b.dataset.tier) === tier) b.classList.add("sel");
    b.onclick = () => {
      tier = Number(b.dataset.tier) as 1 | 2 | 3;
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
  for (const c of CHALLENGES.filter((row) => row.map === mapId && row.tier === tier)) {
    const locked = save.challenges < c.needs;
    const b = document.createElement("button");
    b.className = "card" + (c.id === challengeId ? " sel" : "");
    b.textContent = locked ? `${c.name} locked` : `${c.name} ×${c.bonus}`;
    b.disabled = locked;
    b.onclick = () => {
      challengeId = c.id;
      menu();
    };
    chals.append(b);
  }
  hud.querySelector("#go")!.addEventListener("click", deploy);
  hud.querySelector("#shop")!.addEventListener("click", armory);
}

function armory(): void {
  hud.innerHTML = `<div class="panel"><h2>Armory</h2><p class="muted">Silver ${Math.floor(save.silver)}</p><div class="row" id="shop"></div><button class="card" id="back">Back</button></div>`;
  const root = hud.querySelector("#shop")!;
  for (const item of SHOP) {
    const lvl = save.shop[item.id] ?? 0;
    const price = item.prices[lvl];
    const b = document.createElement("button");
    b.className = "card";
    b.textContent = price == null ? `${item.name} max` : `${item.name} ${price}`;
    b.onclick = () => {
      if (price == null || save.silver < price) return;
      if (item.unlockQuests[lvl] && save.quests.length < item.unlockQuests[lvl]) return;
      save.silver -= price;
      save.shop[item.id] = lvl + 1;
      writeSave(save);
      armory();
    };
    root.append(b);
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

function deploy(): void {
  game = startRun({ map: mapId, tier, charId, save, clock, challenge: challengeId });
  view.buildMap(game);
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
      </div>
    </div>
    <div class="stick" id="stick"><div class="knob" id="knob"></div></div>
    <button class="jump" id="jump">JUMP</button>
    <button class="use" id="use">USE</button>
    <button class="slam" id="slam">SLAM</button>
    <div id="over"></div>`;
  bindStick();
  hud.querySelector("#jump")!.addEventListener("pointerdown", () => (input.jump = true));
  hud.querySelector("#slam")!.addEventListener("pointerdown", () => (input.slam = true));
  hud.querySelector("#use")!.addEventListener("click", () => game && tryUse(game, save));
  overlayPainted = "none";
  refreshHud();
}

function refreshHud(): void {
  if (!game) return;
  const g = game;
  const hp = Math.max(0, g.hp);
  const max = finalStat("maxHp", g.stats.maxHp);
  const timer = g.phase === "swarm" ? g.swarmT : g.phase === "bossmap" ? g.runT : Math.max(0, (g.stageT));
  const who = hud.querySelector("#who");
  if (who) who.textContent = `${CHARACTERS.find((c) => c.id === g.charId)?.name} · LV ${g.level} · ST ${g.stage}`;
  const hpfill = hud.querySelector("#hpfill") as HTMLElement | null;
  if (hpfill) hpfill.style.width = `${(hp / max) * 100}%`;
  const xpfill = hud.querySelector("#xpfill") as HTMLElement | null;
  if (xpfill) xpfill.style.width = `${Math.min(100, (g.xp / xpToNext(g.level)) * 100)}%`;
  const clockEl = hud.querySelector("#clock");
  if (clockEl) clockEl.textContent = `${g.phase.toUpperCase()} ${format(timer)}`;
  const kills = hud.querySelector("#kills");
  if (kills) kills.textContent = `KILLS ${g.kills} · GOLD ${Math.floor(g.gold)}`;
  const diff = hud.querySelector("#diff");
  if (diff) diff.textContent = `DIFF ${Math.round(finalStat("difficulty", g.stats.difficulty) * 100)}%`;
  hud.classList.toggle("busy", g.overlay.kind !== "none");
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
      closeOverlay(g);
      overlayPainted = "force";
      refreshHud();
    });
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
      closeOverlay(g);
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
  if (e.key.toLowerCase() === "e" && game) tryUse(game, save);
  if (e.key.toLowerCase() === "f") input.flex = true;
  if (e.key === "Shift") input.slam = true;
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

let last = performance.now();
let hudTick = 0;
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
    }
  }
  requestAnimationFrame(loop);
}

menu();
requestAnimationFrame(loop);
