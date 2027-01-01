import { wings } from "./sim/air-access";
import {track,observe} from "./run-metrics";
import {choices,finished,measure,reportError,toggleStats} from "./metrics";
import { eventInfo, ampPrices, ampEffects, arsenal, buyStation, grades, perks, roundSize } from "./sim/dead-air";
import { takeRoll } from "./sim/game";
import { actionFor, labelFor, movementLabel } from "./bindings";
import { featuredQuest, hatArt, portrait, rewardArt, showcase, upgrades } from "./showcase";
import { boostPreview } from "./sim/overdrive";
import { revealChest } from "./caches";
import { cardBody, costOf, loadout, statArt, statValue, tradeCards, type Choice } from "./cards";
import { drawRadar, onRadar } from "./radar";
import { levels, preferences, type Option } from "./preferences";
import { bindSettings, settingsRows } from "./settings";
import "@fontsource/anton/latin-400.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import "./pwa";
import { fieldGuide, titleScreen } from "./title";
import { describeItem, describeItemOffer } from "./item-details";
import { claimsShortcut, digit, held, input, keyName, worldMovement, pressKey, releaseActions, releaseAll, releaseKey } from "./controls";
import { countdown, fieldHint, swarmIn } from "./hints";
import { cues, listen, type Cue, type Heard } from "./cues";
import { onStorageRefused, readStored } from "./storage";
import { breathe, chestSound, questSound, playTrack, stopTrack, combatSound, clickSound, pulseSound, enableSound, soundOff, toggleSound, menuMoveSound, menuSelectSound, deploySound, titleTrack } from "./sound";
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronsRight, Swords, BookOpen, Check, ClipboardList, LockKeyhole, Volume2, VolumeX, ChevronsUp, Coins, ChevronsDown, HeartPulse, Pause, RadioTower, Skull } from "lucide-static";
import { illustration, kitRow } from "./kit";
import { CHALLENGES } from "./data/challenges";
import { CHAR_BY_ID, CHARACTERS } from "./data/characters";
import { ITEM_BY_ID, ITEMS } from "./data/items";
import { MAP_BY_ID, MAPS, stagesIn, type MapId } from "./data/maps";
import { BUY_CHARS, HATS, SKINS, TRACKS, type SkinUnlock } from "./data/cosmetics";
import { QUESTS, SHOP, type QuestDef } from "./data/quests";
import { TOME_BY_ID } from "./data/tomes";
import { WEAPON_BY_ID, experimentEffects } from "./data/weapons";
import { finalStat, rsbGoldCost, xpToNext } from "./math";
import {
  SHIELD_DELAY,
  stormLeft,
  broadcast,
  canRebound,
  loadoutLimits,
  banishChest,
  banishOffer,
  buyVendor,
  closeOverlay,
  endRun,
  pickOffer,
  pickMoai,
  pickStat,
  refreshOffers,
  skipOffer,
  startRun,
  step,
  exitLab,
  tryUseManual,
  useTarget,
  acceptBalance,
  describeOffer,
  describeStatOffer,
  nextChestPrice,
  statName,
} from "./sim/game";
import type { GameState, Interact, Overlay } from "./sim/types";
import { bindLook, capture, consumeLook, readSlide, resetTouch, setSlide, stickVector } from "./touch";
import { purchaseSlot, slotUpgrade, weaponSlots, tomeSlots, buyReadyChar, CHAR_NEED, completeQuest, hasUnlock, loadSave, rankOf, skinUnlocked, writeSave, type SaveData } from "./save";
import { CORE, KIT, modelFile } from "./assets";
import type { View } from "./render";
import { dossier, playstyle, weaponBrief } from "./briefing";
import { bossBanner, bossLife, bossName, causeOfDeath, unlockName } from "./names";
import { dropRun, putAway, takeOut, type Kept } from "./suspend";

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const hud = document.querySelector<HTMLDivElement>("#hud")!;
let view: View | undefined;
let engine: Promise<View> | undefined;
function startEngine() {
  return engine ??= import("./render").then(({ View }) => {
    view = new View(canvas);
    (window as unknown as { __view: View }).__view = view;
    return view;
  });
}
/** Cloud save state, drawn as a mark on the Account button. The account module is only loaded once it matters. */
let cloud: import("./account").Status = "off";
let resuming = false, unreachable = false;
let save: SaveData = loadSave();
let game: GameState | null = null;
/** The run that was left in the middle, while the menus are up. */
let kept: Kept | null = takeOut();
let deadAir = !!kept?.run.air;
let mapId: MapId = kept?.run.map ?? "yard";
let tier: 1 | 2 | 3 = kept?.run.tier ?? 1;
let charId = kept?.run.charId ?? "scout";
let challengeId: string | null = kept?.run.challenge ?? null;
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

/** What the save held when the run began, so the debrief can show what the run earned. */
let before = { silver: 0, quests: 0 };
/** When the report may cover the end of a run. The view keeps drawing until then. 0 while the run is on. */
let curtain = 0;
/** The overlay on screen. The sim replaces the object with every change, so a new object means a repaint. */
let painted: Overlay | null = null;

// Touch UI follows the *current* input, not a one-shot guess at load: coarse primary pointer
// (phones/tablets) starts in touch mode; a real touch/pen press switches hybrid devices over,
// and a mouse press switches back to whatever the primary pointer says.
const coarseMq = window.matchMedia("(pointer: coarse)");
let touchUi = coarseMq.matches;
function syncTouchUi(): void {
  hud.classList.toggle("touch-ui", touchUi);
}
function setTouchUi(value: boolean): void {
  if (touchUi === value) return;
  touchUi = value;
  syncTouchUi();
  if (!value) resetStick();
}
coarseMq.addEventListener("change", (e) => setTouchUi(e.matches));
window.addEventListener("pointerdown", (e) => {
  if (!game) enableSound();
  if (e.pointerType === "touch" || e.pointerType === "pen") setTouchUi(true);
  else if (e.pointerType === "mouse") setTouchUi(coarseMq.matches);
}, { capture: true });
hud.addEventListener("contextmenu", (e) => {
  if (touchUi) e.preventDefault();
});
function buzz(ms = 10): void {
  if (!preferences.vibration || !touchUi) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* iOS Safari has no Vibration API; feedback there stays visual */
  }
}

// Share the actual loader with Deploy. Leave scene construction and shader compilation
// until the player has chosen a run, since both depend on its seed and graphics settings.
function canPrefetch() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return !document.hidden && !connection?.saveData;
}

function prefetch() {
  if (!canPrefetch()) return;
  const map = mapId;
  void startEngine().then(renderer => renderer.preload(map)).catch(() => {
    // Deploy retries missing files and owns the error screen.
  });
}

/** The title plays its full opening the first time it shows, and again after a run. */
let opening = true;
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Moves the one menu cursor. Mouse, arrow keys and focus all steer the same highlight. */
function select(action: HTMLButtonElement, quiet = false): void {
  if (action.classList.contains("on")) return;
  hud.querySelectorAll("nav .action.on").forEach(a => a.classList.remove("on"));
  action.classList.add("on");
  if (!quiet) menuMoveSound();
}

/** A short burst of static before the loading screen, so Deploy lands like a switch thrown. */
let transmitting = false;
function transmit(start: () => Promise<void>): void {
  if (transmitting) return;
  if (still.matches) { void start(); return; }
  transmitting = true;
  hud.classList.add("transmit");
  setTimeout(() => {
    transmitting = false;
    hud.classList.remove("transmit");
    void start();
  }, 260);
}

// The poster leans away from the pointer a little, the operator towards it.
let leanFrame = 0;
hud.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse" || !hud.classList.contains("home") || leanFrame) return;
  leanFrame = requestAnimationFrame(() => {
    leanFrame = 0;
    hud.style.setProperty("--px", (e.clientX / innerWidth * 2 - 1).toFixed(3));
    hud.style.setProperty("--py", (e.clientY / innerHeight * 2 - 1).toFixed(3));
  });
});

let debugSession: { save: SaveData; touch: boolean } | undefined;
function menu(): void {
  if (import.meta.env.DEV && debugSession) {
    save = debugSession.save;
    setTouchUi(debugSession.touch);
    debugSession = undefined;
    if (view) view.debugTime = undefined;
  }
  cancelAnimationFrame(frame);
  game = null;
  track();
  relock = false;
  if (view) view.live = false;
  loading++;
  curtain = 0;
  painted = null;
  hud.className = "home";
  syncTouchUi();
  releaseAll();
  resetTouch();
  titleTrack();
  const operator = CHARACTERS.find(c => c.id === charId)!;
  const map = MAPS.find(m => m.id === mapId)!;
  const left = kept && (kept.run.air ? `Dead Air · Round ${kept.run.air.round}` : `${MAP_BY_ID[kept.run.map].name} · LV ${kept.run.level} · ${format(kept.run.realT)}`);
  hud.innerHTML = titleScreen(operator.name, map.name, mapId === "fog" ? 3 : tier, save.silver, showcase(save,charId), CHALLENGES.find(c => c.id === challengeId)?.name, left ?? undefined, deadAir, opening);
  opening = false;
  for (const action of hud.querySelectorAll<HTMLButtonElement>("nav .action")) {
    action.addEventListener("pointerenter", e => {
      if (e.pointerType !== "mouse") return;
      // Enter then takes the line under the pointer, not one left focused by the keyboard.
      const held = document.activeElement;
      if (held instanceof HTMLElement && held !== action && held.closest("nav")) held.blur();
      select(action);
    });
    // A tap focuses too, but it is already on its way to the click.
    action.addEventListener("focus", () => { if (action.matches(":focus-visible")) select(action); });
  }
  hud.querySelector("#leaderboard")!.addEventListener("click", async () => {
    try {
      const [{ showLeaderboard }, account] = await Promise.all([import("./leaderboard"), cloud !== "off" ? import("./account") : undefined]);
      if (hud.querySelector("#leaderboard") && !document.querySelector("dialog[open]"))
        showLeaderboard({ account: openAccount, callsign: account?.leaderboard.callsign(), join: account?.leaderboard.join });
    } catch { notice("Leaderboard unavailable."); }
  });
  document.querySelector("#account")?.addEventListener("click",openAccount);
  paintCloud();
  void resumeCloud();
  hud.querySelector("#go")!.addEventListener("click", () => transmit(() => kept ? resume() : deploy()));
  const sound = hud.querySelector<HTMLButtonElement>("#sound")!;
  const updateSound = () => {
    sound.innerHTML = soundOff() ? VolumeX : Volume2;
    sound.title = soundOff() ? "Enable sound" : "Mute sound";
    sound.setAttribute("aria-label", sound.title);
  };
  updateSound();
  sound.onclick = () => {
    toggleSound();
    updateSound();
  };
  hud.querySelectorAll("#inspect,#operators").forEach(b=>b.addEventListener("click",()=>operators(menu)));
  hud.querySelector("#uniform")!.addEventListener("click",locker);
  const target=hud.querySelector<HTMLButtonElement>("#target");
  if(target) target.onclick=()=>quests(menu,target.dataset.quest);
  hud.querySelector("#setup")!.addEventListener("click", setup);
  hud.querySelector("#brief")!.addEventListener("click", setup);
  hud.querySelector("#shop")!.addEventListener("click", () => armory());
  hud.querySelector("#locker")!.addEventListener("click", locker);
  hud.querySelector("#quests")!.addEventListener("click", () => quests());
  hud.querySelector("#help")!.addEventListener("click", () => screen("Field manual", "manual", fieldGuide(touchUi)));
  hud.querySelector("#settings")!.addEventListener("click", () => {
    screen("Settings", "options", settingsRows());
    bindSettings(hud, optionChanged);
  });
  hud.querySelector("#fullscreen")?.addEventListener("click", async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  });
}

function optionChanged(key: Option | "graphics"): void {
  if (key === "economy" || key === "graphics") view?.resize();
  if (key === "vibration") buzz();
}

function screen(title: string, page: string, body: string, bottom = "", back = menu) {
  const sections = [
    ["armory","Armory",()=>armory()],
    ["locker","Locker",locker],
    ["quests","Quests",()=>quests()],
  ] as const;
  const tabs = back===menu && sections.some(([id])=>id===page);
  const offset = hud.querySelector(`.${page} .field-body`)?.scrollTop ?? 0;
  const fresh = !hud.querySelector(`.field-screen.${page}`);
  const held = fresh ? undefined : locator(document.activeElement);
  hud.innerHTML = `<main class="panel field-screen ${page}${fresh ? " enter" : ""}">
    <header><button id="back" aria-label="Back">${ArrowLeft}</button><h2>${title}</h2>
    <span>${Coins} ${Math.floor(save.silver)} <small>Silver</small></span></header>
    ${tabs ? `<nav class="sections" aria-label="Progression"><kbd aria-hidden="true">Q</kbd>${sections.map(([id,label])=>
      `<button data-section="${id}" ${id===page?'aria-current="page" disabled':""}>${label}</button>`).join("")}<kbd aria-hidden="true">E</kbd></nav>` : ""}
    <section class="field-body"><div class="field-content">${body}</div></section>${bottom}
    <div class="prompts" aria-hidden="true"><span><kbd>Esc</kbd>Back</span>${tabs ? "<span><kbd>Q</kbd><kbd>E</kbd>Tabs</span>" : ""}<span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd>Move</span><span><kbd>Enter</kbd>Select</span></div>
  </main>`;
  if (held) hud.querySelector<HTMLElement>(held)?.focus({ preventScroll: true });
  hud.querySelector("#back")!.addEventListener("click",back);
  if(tabs) for (const [id,,open] of sections) {
    hud.querySelector<HTMLButtonElement>(`[data-section="${id}"]`)!.onclick=open;
  }
  return () => { hud.querySelector(".field-body")!.scrollTop = offset; };
}

/** A selector that finds the same control after its page redraws, so the keyboard cursor stays put. */
function locator(el: Element | null): string | undefined {
  if (!(el instanceof HTMLElement) || el === document.body) return;
  if (el.id) return "#" + CSS.escape(el.id);
  const data = [...el.attributes].find(a => a.name.startsWith("data-"));
  return data && `${el.tagName.toLowerCase()}[${data.name}="${CSS.escape(data.value)}"]`;
}

/** Arrow keys walk a menu page by position, like a pad, and Q / E flip its tabs. */
function pageKeys(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const page = hud.querySelector<HTMLElement>(".field-screen");
  if (!page) return;
  const key = e.key.toLowerCase();
  if (key === "q" || key === "e") {
    if (e.repeat) return;
    const tabs = [...page.querySelectorAll<HTMLButtonElement>(".sections button")];
    const at = tabs.findIndex(t => t.hasAttribute("aria-current"));
    if (at >= 0) tabs[(at + (key === "q" ? -1 : 1) + tabs.length) % tabs.length].click();
    return;
  }
  const dir = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, number[]>)[e.key];
  if (!dir) return;
  const from = document.activeElement instanceof HTMLElement && page.contains(document.activeElement) ? document.activeElement : undefined;
  if (from instanceof HTMLInputElement && from.type === "range" && dir[0]) return;
  e.preventDefault();
  const items = [...page.querySelectorAll<HTMLElement>("button:not(:disabled),summary,input,select")].filter(el => el.getClientRects().length);
  let best: HTMLElement | undefined;
  if (!from) best = items.find(el => !el.closest("header,.sections")) ?? items[0];
  else {
    const a = from.getBoundingClientRect();
    let score = Infinity;
    for (const el of items) {
      if (el === from || el.contains(from) || from.contains(el)) continue;
      const b = el.getBoundingClientRect();
      const along = dir[0] ? (dir[0] > 0 ? b.left - a.right : a.left - b.right) : (dir[1] > 0 ? b.top - a.bottom : a.top - b.bottom);
      if (along < -6) continue;
      const gap = dir[0] ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
      const drift = dir[0] ? Math.abs(b.top + b.height / 2 - a.top - a.height / 2) : Math.abs(b.left + b.width / 2 - a.left - a.width / 2);
      const total = Math.max(0, along) + gap * 4 + drift * .15;
      if (total < score) { score = total; best = el; }
    }
  }
  if (!best) return;
  best.focus();
  best.scrollIntoView({ block: "nearest", inline: "nearest" });
  menuMoveSound();
}

// The pointer gets the same tick as the keyboard when it crosses onto another control on a page.
let lastHover: Element | null = null;
hud.addEventListener("pointerover", e => {
  if (game || e.pointerType !== "mouse") return;
  const over = (e.target as Element).closest(".field-screen :is(button:enabled,summary)");
  if (over && over !== lastHover) menuMoveSound();
  lastHover = over;
});

function operators(back:()=>void, preview=charId): void {
  const owned=(id:string)=>hasUnlock(save,"char:"+id);
  const roster=CHARACTERS.map(c=>`<button data-operator="${c.id}"${owned(c.id)?"":' class="locked"'} aria-label="${c.name}${owned(c.id)?"":", locked"}">
    ${portrait(c.id,save.skins[c.id])}<span>${c.name}</span>${owned(c.id)?c.id===charId?Check:"":LockKeyhole}
  </button>`).join("");
  screen("Operators","operators",`
    <div class="lineup"><button id="prevOp" aria-label="Previous operator">${ChevronLeft}</button>
      <div id="roster">${roster}</div>
      <button id="nextOp" aria-label="Next operator">${ChevronRight}</button></div>
    <div id="profile" aria-live="polite"></div>`,
    '<div class="deployrow"><button id="choose" class="card go"></button></div>',back);
  const strip=hud.querySelector<HTMLElement>("#roster")!;
  const choose=hud.querySelector<HTMLButtonElement>("#choose")!;
  const buttons=[...strip.querySelectorAll("button")];
  const show=(id:string)=>{
    preview=id;
    const c=CHAR_BY_ID[id], weapon=WEAPON_BY_ID[c.startWeapon];
    const locked=!owned(id), cost=BUY_CHARS[id];
    const ready=locked && !!cost && hasUnlock(save,"ready:"+id);
    const goals=ready?"Available in the Armory":questFor("char:"+id)+charNeedText(id);
    buttons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.operator===id)));
    const current=buttons.find(b=>b.dataset.operator===id)!;
    if (strip.scrollWidth > strip.clientWidth) {
      strip.scrollLeft=current.offsetLeft-(strip.clientWidth-current.offsetWidth)/2;
    }
    hud.querySelector("#profile")!.innerHTML=`
      <div class="op-hero">
        ${portrait(id,save.skins[id])}
        <div><small>${locked?"Locked":"Rank "+rankOf(save,id)}</small><b>${c.name}</b>
          <p>${playstyle[id]}</p>
        </div>
      </div>
      <article class="op-weapon">
        <i>${illustration(c.startWeapon,true)}</i>
        <div><small>Starting weapon</small><strong>${weapon.name}</strong></div>
        <p>${weaponBrief[c.startWeapon]}</p>
      </article>
      ${locked?`<p class="op-goal">${LockKeyhole} ${goals}${cost?` · ${cost} silver`:""}</p>`:""}
      <div class="dossier"><small>Stats & abilities</small>${dossier(c).map(line=>`<p>${line}</p>`).join("")}</div>`;
    hud.querySelector("#profile")!.scrollTop=0;
    choose.disabled=locked && !ready;
    choose.textContent=locked ? ready?"Open Armory":"Locked" : id===charId?"Continue with "+c.name:"Select "+c.name;
    choose.onclick=()=>{
      if(ready) {
        armory(()=>operators(back,id));
        hud.querySelector(`[data-purchase="${id}"]`)?.scrollIntoView({block:"center"});
        return;
      }
      if(!owned(id)) return;
      charId=id;
      back();
    };
  };
  const cycle=(step:number)=>{
    const i=CHARACTERS.findIndex(c=>c.id===preview);
    show(CHARACTERS[(i+step+CHARACTERS.length)%CHARACTERS.length].id);
  };
  buttons.forEach(b=>{
    b.onclick=()=>show(b.dataset.operator!);
    b.onfocus=()=>{ if(b.matches(":focus-visible") && preview!==b.dataset.operator) show(b.dataset.operator!); };
  });
  hud.querySelector("#prevOp")!.addEventListener("click",()=>cycle(-1));
  hud.querySelector("#nextOp")!.addEventListener("click",()=>cycle(1));
  strip.onkeydown=e=>{
    if(e.key!=="ArrowLeft" && e.key!=="ArrowRight") return;
    e.preventDefault();
    cycle(e.key==="ArrowLeft"?-1:1);
    strip.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
  };
  show(preview);
}

function setup(): void {
  const rule = CHALLENGES.find(c=>c.id===challengeId);
  const restore = screen("Run setup","setup",`
    <button class="card change-op" id="changeOp">${portrait(charId,save.skins[charId])}
      <span><b>${CHAR_BY_ID[charId].name}</b>${WEAPON_BY_ID[CHAR_BY_ID[charId].startWeapon].name}</span>
      <strong>Change ${ChevronRight}</strong></button>
    <div class="row modes">
      <button class="card ${deadAir ? "" : "sel"}" data-mode="expedition">Expedition</button>
      <button class="card ${deadAir ? "sel" : ""}" data-mode="air">Dead Air</button>
    </div>
    ${deadAir ? `<h3>Station 07 · Endless rounds</h3>
      <p>Clear the horde. Face the Warden every tenth round. Pick a stat every third round.</p>
      <p><b class="box-key">◆ Mystery Box</b> · 950 credits per spin. Keep up to ${weaponSlots(save)} weapons. Duplicates upgrade yours.</p>
      <p>Special rounds start at round 5. Clear one to guarantee an experimental weapon on your next spin.</p>
      <p><b class="perk-key">◆ Power</b> · Buy the generator gate for 1,250 CR and flip the breaker to enable perks and lab access.</p>
      <p><b class="perk-key">▲ Perks</b> · Choose four of six</p>
      <p><b class="amp-key">◆ Amplifier</b> · Take the lab lift between rounds</p>
      <p class="muted">Personal best · Round ${save.counters.airRound ?? 0} · ${save.counters.airKills ?? 0} kills</p>` : ""}
    <div class="expedition-options" ${deadAir ? "hidden" : ""}>
    <h3>Drop zone</h3>
    <div class="row" id="maps"></div>
    <details class="lockedbox" id="maplocks"><summary>Unlock more zones</summary><div id="mapreq"></div></details>
    <h3>Tier</h3>
    <div class="row" id="tiers">
      ${mapId === "fog" ? '<button class="card sel" disabled>Tier 3 · Cemetery</button>' :
      [1,2,3].map(n => `<button class="card" data-tier="${n}"><b>Tier ${n}</b><span>${n} stage${n > 1 ? "s" : ""}</span></button>`).join("")}
    </div>
    <details class="lockedbox" ${challengeId ? "open" : ""}><summary>Challenges · ${rule?.name ?? "Standard"}</summary><div class="row" id="chals"></div></details>
    <button class="capacity" id="capacity">${Swords} ${rule?.noWeapons ? 0 : rule?.slots || weaponSlots(save)} weapons ${BookOpen} ${rule?.slots || tomeSlots(save)} tomes <b>Armory ${ChevronRight}</b></button>
    ${rule?.slots || rule?.noWeapons ? "<p>Challenge rules override equipment capacity.</p>" : ""}</div>`,
    `<div class="deployrow"><button class="card go" id="go">Deploy ${ChevronsRight}${kept ? "<small>Ends the run you left</small>" : ""}</button></div>`);
  for (const button of hud.querySelectorAll<HTMLButtonElement>("[data-mode]")) {
    button.onclick = () => {
      deadAir = button.dataset.mode === "air";
      if (deadAir) {
        mapId = "yard";
        challengeId = null;
        prefetch();
      }
      setup();
    };
  }
  hud.querySelector("#capacity")!.addEventListener("click",()=>armory(setup));
  hud.querySelector("#changeOp")!.addEventListener("click",()=>operators(setup));
  const maps = hud.querySelector("#maps")!;
  for (const m of MAPS) {
    const locked = m.unlock !== "default" && !save.unlocks.includes(`map:${m.id}`);
    const b = document.createElement("button");
    b.className = "card" + (m.id === mapId ? " sel" : "");
    b.innerHTML = `${locked ? LockKeyhole : RadioTower} ${m.name}`;
    if (locked) {
      hud.querySelector("#mapreq")!.insertAdjacentHTML("beforeend",`<p><b>${m.name}</b> · ${questFor(`map:${m.id}`)}</p>`);
      continue;
    }
    b.disabled = locked;
    b.onclick = () => {
      if (mapId === m.id) return;
      mapId = m.id;
      challengeId = null;
      prefetch();
      setup();
    };
    maps.append(b);
  }
  if (!hud.querySelector("#mapreq")!.children.length) hud.querySelector("#maplocks")!.remove();
  hud.querySelectorAll("[data-tier]").forEach((el) => {
    const b = el as HTMLButtonElement;
    if (Number(b.dataset.tier) === tier) b.classList.add("sel");
    b.onclick = () => {
      if (tier === Number(b.dataset.tier)) return;
      tier = Number(b.dataset.tier) as 1 | 2 | 3;
      challengeId = null;
      setup();
    };
  });
  const chals = hud.querySelector("#chals")!;
  const none = document.createElement("button");
  none.className = "card" + (!challengeId ? " sel" : "");
  none.textContent = "Standard run";
  none.onclick = () => {
    if (!challengeId) return;
    challengeId = null;
    setup();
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
      if (challengeId === c.id) return;
      challengeId = c.id;
      setup();
    };
    chals.append(b);
  }
  hud.querySelector("#go")!.addEventListener("click", () => void deploy());
  for (const button of hud.querySelectorAll(".setup .row button")) {
    button.setAttribute("aria-pressed",String(button.classList.contains("sel")));
  }
  restore();
}

function missionRow(q: QuestDef, tick = "", tracked?:string): string {
  const opens = unlockName(q.unlock);
  const track=tracked && opens && !hasUnlock(save,q.unlock)
    ? `<button class="track" aria-pressed="${q.id===tracked}" data-track-quest="${q.id}">${q.id===tracked?"On home":"Track"}</button>` : "";
  return `<div class="mission" data-mission="${q.id}"><i>${rewardArt(q.unlock)}</i><span>${tick}${q.name}${opens ? `<small>${opens}</small>` : ""}</span><aside><b>${Coins} ${q.reward}</b>${track}</aside></div>`;
}

/** Quest rewards sorted into the shelves a player thinks in. */
const QUEST_KINDS = [["all","All"],["char","Operators"],["wep","Weapons"],["item","Items"],["tome","Tomes"],["more","Other"]] as const;
const questKind = (q: QuestDef) => {
  const kind = q.unlock.split(":")[0];
  return QUEST_KINDS.some(([id]) => id === kind) ? kind : "more";
};
let questShelf = "all";

function quests(back = menu, focus?:string): void {
  const finished = save.quests.length;
  if (focus) questShelf = "all";
  const restore = screen("Quests","quests",`<h3>${finished} / ${QUESTS.length} completed</h3>
    <progress max="${QUESTS.length}" value="${finished}"></progress>
    <div class="filters"><button class="card sel">Active <small>${QUESTS.length - finished}</small></button><button class="card">Completed <small>${finished}</small></button></div>
    <div class="kinds" role="group" aria-label="Reward">${QUEST_KINDS.map(([id,label])=>`<button data-kind="${id}" aria-pressed="${id===questShelf}">${label}</button>`).join("")}</div>
    <div class="row" id="list"></div>`, "", back);
  const filters = hud.querySelectorAll<HTMLButtonElement>(".filters button");
  const kinds = hud.querySelectorAll<HTMLButtonElement>(".kinds button");
  let showing = false;
  const show = (done: boolean) => {
    showing = done;
    filters.forEach((b,i)=>{
      b.classList.toggle("sel",Boolean(i)===done);
      b.setAttribute("aria-pressed",String(Boolean(i)===done));
    });
    const listed = QUESTS.filter(q=>save.quests.includes(q.id)===done);
    kinds.forEach(b=>{
      const count = b.dataset.kind==="all" ? listed.length : listed.filter(q=>questKind(q)===b.dataset.kind).length;
      b.innerHTML = `${QUEST_KINDS.find(([id])=>id===b.dataset.kind)![1]} <small>${count}</small>`;
      b.setAttribute("aria-pressed",String(b.dataset.kind===questShelf));
    });
    const rows = listed.filter(q=>questShelf==="all" || questKind(q)===questShelf);
    const tracking=done ? undefined : featuredQuest(save)?.id;
    hud.querySelector("#list")!.innerHTML = rows.map(q=>
      missionRow(q, done ? "✓ " : "",tracking)).join("") ||
      "<p>Nothing here yet.</p>";
    hud.querySelectorAll<HTMLButtonElement>("[data-track-quest]").forEach(b=>b.onclick=()=>{
      if (b.getAttribute("aria-pressed")==="true") return;
      save.trackedQuest=b.dataset.trackQuest;
      writeSave(save);
      const previous = hud.querySelector<HTMLButtonElement>('[data-track-quest][aria-pressed="true"]');
      if (previous) {
        previous.setAttribute("aria-pressed","false");
        previous.textContent="Track";
      }
      b.setAttribute("aria-pressed","true");
      b.textContent="On home";
    });
  };
  filters.forEach((b,i)=>b.onclick=()=>show(Boolean(i)));
  kinds.forEach(b=>b.onclick=()=>{ questShelf=b.dataset.kind!; show(showing); });
  show(false);
  restore();
  if (focus) {
    const row=hud.querySelector(`[data-mission="${focus}"]`);
    row?.classList.add("featured");
    row?.scrollIntoView({block:"center"});
  }
}

function armory(back = menu, message = ""): void {
  const restore = screen("Armory","armory",`<h3>Equipment capacity</h3>
    <p class="muted" role="status">${message || "Slots let you carry more gear from level-ups."}</p>
    <div id="slots"></div><button id="quest-progress">${ClipboardList} ${save.quests.length} ${save.quests.length === 1 ? "quest" : "quests"} completed ${ChevronRight}</button>
    <h3>Permanent upgrades</h3><div class="row" id="shop"></div>`, "", back);
  const refresh = (notice = "")=>armory(back,notice);
  hud.querySelector("#quest-progress")!.addEventListener("click",()=>quests(()=>refresh()));
  const root = hud.querySelector("#shop")!;
  for (const item of SHOP) {
    const lvl = save.shop[item.id] ?? 0;
    const price = item.prices[lvl];
    const track = item.id;
    if (track === "wslots" || track === "tslots") {
      const {owned, cost, remaining, canBuy} = slotUpgrade(save,track);
      const full = owned === 4;
      const section = document.createElement("article");
      const icon = track==="wslots" ? Swords : BookOpen;
      const action = full ? "Fully equipped" : remaining ? `Complete ${remaining} more quest${remaining===1?"":"s"}` :
        canBuy ? `Unlock slot ${owned+1}` : `Need ${Math.ceil(cost-save.silver)} more silver`;
      section.innerHTML = `<strong>${icon} ${item.name}<span>${owned} / 4</span></strong>
        <div class="slot-meter">${[1,2,3,4].map(n=>`<i class="${n<=owned?"owned":""}">${n<=owned?Check:LockKeyhole} ${n}</i>`).join("")}</div>
        <button class="slotshop" data-track="${track}" ${canBuy?"":"disabled"}>${action}
          ${full?"":`<span>${Coins} ${cost}</span>`}</button>
        ${lvl>0?`<button class="refund">Refund slot ${owned} · ${item.prices[lvl-1]} silver</button>`:""}`;
      section.querySelector<HTMLButtonElement>(".slotshop")!.onclick=()=>{
        if (!purchaseSlot(save,track,owned+1)) return;
        writeSave(save);
        refresh(`${track==="wslots"?"Weapon":"Tome"} slot ${owned+1} equipped for future runs.`);
      };
      const refund = section.querySelector<HTMLButtonElement>(".refund");
      if (refund) refund.onclick = () => {
        save.shop[track] = lvl-1;
        save.silver += item.prices[lvl-1];
        save.purchased = Math.max(0,save.purchased-1);
        writeSave(save);
        refresh("Slot refunded. Silver returned.");
      };
      hud.querySelector("#slots")!.append(section);
      continue;
    }
    const b = document.createElement("button");
    b.className = "card";
    const gated = Boolean(item.unlockQuests[lvl] && save.quests.length < item.unlockQuests[lvl]);
    const shopLocked =
      (item.id === "toggler" && !hasUnlock(save, "shop:toggler") && save.purchased < 40) ||
      (item.id === "boombox" && !hasUnlock(save, "shop:boombox"));
    const [icon,effect]=upgrades[item.id];
    const state=shopLocked ? item.id==="toggler" ? "Purchase 40 unlocks" : "Activate every Station 07 boombox"
      : gated ? `Finish ${item.unlockQuests[lvl]} quests` : price==null ? "Max level" : `${Coins} ${price} silver`;
    b.innerHTML=`<i>${icon}</i><strong>${item.name} · ${lvl}/${item.prices.length}</strong><span>${effect}</span><small>${state}</small>`;
    b.classList.add("upgrade");
    b.disabled = shopLocked || gated || price == null || price > save.silver;
    b.onclick = () => {
      if (price == null || save.silver < price || gated) return;
      save.silver -= price;
      save.shop[item.id] = lvl + 1;
      save.purchased++;
      if (save.purchased >= 40) completeQuest(save, "q-shop-toggler");
      writeSave(save);
      refresh();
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
        refresh();
      };
      root.append(back);
    }
  }
  for (const c of CHARACTERS) {
    if (!hasUnlock(save, `ready:${c.id}`) || hasUnlock(save, `char:${c.id}`)) continue;
    const price = BUY_CHARS[c.id];
    const b = document.createElement("button");
    b.className = "card";
    b.dataset.purchase=c.id;
    b.innerHTML = `${portrait(c.id)} Buy ${c.name} ${price}`;
    b.onclick = () => {
      if (!buyReadyChar(save, c.id)) return;
      writeSave(save);
      refresh();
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
      b.setAttribute("aria-pressed",String(save.music === t.id));
      b.onclick = () => {
        save.music = t.id;
        writeSave(save);
        playTrack(save.music);
        for (const track of tracks.querySelectorAll("button")) {
          track.classList.toggle("sel",track===b);
          track.setAttribute("aria-pressed",String(track===b));
        }
      };
      tracks.append(b);
    }
    hud.querySelector(".field-content")!.append(tracks);
  }
  if ((save.shop.toggler ?? 0) > 0) {
    const filt = document.createElement("div");
    filt.className = "row scroll";
    for (const item of ITEMS) {
      const b = document.createElement("button");
      b.className = "card";
      const update = () => {
        const enabled = !save.disabledItems.includes(item.id);
        b.classList.toggle("sel",enabled);
        b.setAttribute("aria-pressed",String(enabled));
        b.textContent = enabled ? item.name : item.name+" off";
      };
      update();
      b.onclick = () => {
        if (save.disabledItems.includes(item.id)) save.disabledItems = save.disabledItems.filter((id) => id !== item.id);
        else save.disabledItems.push(item.id);
        writeSave(save);
        update();
      };
      filt.append(b);
    }
    hud.querySelector(".field-content")!.append(filt);
  }
  restore();
}

function locker(): void {
  const restore = screen("Locker","locker",`<h3>${CHARACTERS.find(c=>c.id===charId)?.name} · Uniform</h3><div class="row" id="skins"></div>
    <h3>Headgear</h3><div class="row" id="hats"></div>
    <details class="lockedbox"><summary>Locked headgear</summary><div class="row" id="locked-hats"></div></details>`);
  function select(button: HTMLButtonElement) {
    if (button.classList.contains("sel")) return;
    for (const item of button.parentElement!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")) {
      const active = item === button;
      item.classList.toggle("sel",active);
      item.setAttribute("aria-pressed",String(active));
      const status = item.querySelector("span");
      if (status) status.textContent = active ? "Equipped" : "Equip";
      const title = item.querySelector("b");
      if (title) {
        title.querySelector("svg")?.remove();
        if (active) title.insertAdjacentHTML("beforeend",Check);
      }
    }
    writeSave(save);
  }
  const hats = hud.querySelector("#hats")!;
  const none = document.createElement("button");
  none.className = "card" + (!save.hat ? " sel" : "");
  none.textContent = "No hat";
  none.setAttribute("aria-pressed",String(!save.hat));
  none.onclick = () => {
    save.hat = "";
    select(none);
  };
  hats.append(none);
  for (const h of HATS) {
    const locked = !hasUnlock(save, `hat:${h.id}`);
    const b = document.createElement("button");
    b.className = "card" + (save.hat === h.id ? " sel" : "");
    b.innerHTML=`${hatArt(h.id)}<strong>${h.name}</strong><span>${locked?LockKeyhole+" "+h.how:save.hat===h.id?"Equipped":"Equip"}</span>`;
    b.setAttribute("aria-pressed",String(save.hat===h.id));
    b.disabled = locked;
    b.onclick = () => {
      save.hat = h.id;
      select(b);
    };
    (locked ? hud.querySelector("#locked-hats")! : hats).append(b);
  }
  const skins = hud.querySelector("#skins")!;
  for (const s of SKINS.filter((row) => row.charId === charId)) {
    const locked = !skinUnlocked(save, s.id);
    const b = document.createElement("button");
    b.className = "card" + (save.skins[charId] === s.id ? " sel" : "");
    const colour = "#"+s.color.toString(16).padStart(6,"0");
    const equipped = save.skins[charId] === s.id;
    b.innerHTML = `${portrait(charId,s.id)}<i style="--dye:${colour}"></i><b>${s.name} ${locked?LockKeyhole:equipped?Check:""}</b>
      <span>${locked && s.unlock !== "default" ? skinHow(s.unlock) : equipped?"Equipped":"Equip"}</span>`;
    b.setAttribute("aria-pressed",String(equipped));
    b.disabled = locked;
    b.onclick = () => {
      save.skins[charId] = s.id;
      select(b);
    };
    skins.append(b);
  }
  restore();
}

hud.addEventListener("click", event => {
  const button = (event.target as Element).closest("button");
  if (!button) return;
  enableSound();
  if (button.id === "go" && button.classList.contains("action")) deploySound();
  else if (button.classList.contains("action")) menuSelectSound();
  else clickSound();
}, true);

function firePulse() {
  if (!game || game.signal < 100 || game.overlay.kind !== "none") return;
  const was = listen(game);
  broadcast(game, save);
  pulseSound();
  respond(game, was);
  refreshHud();
}

/** Uses the thing beside him. */
function useNearby(): void {
  if (!game || game.overlay.kind !== "none") return;
  const was = listen(game);
  const oldSite = game.air?.site;
  const target = useTarget(game);
  tryUseManual(game, save);
  if (target?.kind==="control" && !game.interact.includes(target)) {
    const action = target.action;
    if (action==="breaker") announce("Power restored","Perks online · Lab unlocked");
    else if (action==="chamber") announce("Containment","Five elites","threat");
    else announce(wings[action].name,game.air?.access?.open.length===4 ? "Station perimeter open" : "Gate open");
  }
  if (game.air && oldSite !== game.air.site) notice("Mystery Box moved · Follow the gold diamond");
  respond(game, was);
  settle();
}

const TIPS = [
  "Jump as a slam lands to launch yourself clear.",
  "Shields come back after five seconds without a hit.",
  "Hold a cyan ring to power a relay. It also refills your pulse.",
  "Your weapons aim and fire on their own. Your job is to keep moving.",
  "Slide downhill to outrun anything on foot.",
  "A full pulse stuns the crowd and clears shots out of the air.",
];
let loading = 0;

/** Waits for the map with a progress bar. False if the player went back, or if it cannot be loaded. `again` starts over from there. */
async function tuneIn(run: GameState, partial: boolean, again: (partial?: boolean) => Promise<void>): Promise<boolean> {
  const map = mapId, ticket = ++loading;
  const current = () => ticket === loading;
  const panel = (body: string) => {
    hud.className = "home";
    hud.innerHTML = `<div class="panel tuning"><div>${body}<button class="card" id="back">Back</button></div></div>`;
    hud.querySelector("#back")!.addEventListener("click", menu);
  };
  panel(`${RadioTower}<h2>${MAP_BY_ID[map].name}</h2><h3 role="status">Starting graphics</h3>
    <progress max="1" value="0" aria-label="Loading"></progress><p>${run.air ? "Follow the gold diamond. Use the Mystery Box to spend your credits." : TIPS[Math.floor(Math.random() * TIPS.length)]}</p>`);
  const bar = hud.querySelector("progress")!;
  const status = hud.querySelector('[role="status"]')!;
  const poll = setInterval(() => {
    if (!view) return;
    bar.value = view.progress(map);
    const step = bar.value < .7 ? "Loading equipment and terrain" :
      bar.value === .7 ? "Preparing characters" : "Preparing lighting and shaders";
    if (status.textContent !== step) status.textContent = step;
  }, 90);
  try {
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    if (!current()) return false;
    const renderer = await startEngine();
    if (!current()) return false;
    await renderer.prepare(map, partial, current, run, "launch");
    return current();
  } catch {
    if (!current()) return false;
    const drawable = !view || await view.started.then(() => true, () => false);
    reportError(drawable ? "assets" : "graphics");
    panel(drawable
      ? `${RadioTower}<h2>Signal lost</h2><p>Part of ${MAP_BY_ID[map].name} did not download. Check the connection and try again.</p>
        <button class="card go" id="again">Try again</button>${view ? '<button class="card" id="anyway">Play without it</button>' : ""}`
      : `${RadioTower}<h2>No picture</h2><p>This browser could not start 3D graphics. Turn on hardware acceleration, or open the game in another browser.</p>`);
    hud.querySelector("#again")?.addEventListener("click", () => view ? void again() : location.reload());
    hud.querySelector("#anyway")?.addEventListener("click", () => void again(true));
    return false;
  } finally {
    clearInterval(poll);
  }
}

async function deploy(partial = false): Promise<void> {
  const ch = CHARACTERS.find((c) => c.id === charId);
  if (!ch || (ch.unlock !== "default" && !hasUnlock(save, `char:${charId}`))) return menu();
  // Vault challenges award a quest on entry. Cancelling deployment must not grant it.
  const launchSave = CHALLENGES.some(c => c.id === challengeId && c.vault) ? structuredClone(save) : save;
  const run = startRun({ deadAir, map: mapId, tier: mapId === "fog" ? 3 : tier, charId, save: launchSave, clock, challenge: challengeId });
  if (!view?.isReady(mapId, run) && !await tuneIn(run, partial, deploy)) return;
  if (!view) return;
  save = launchSave;
  enter(view, run, { silver: save.silver, quests: save.quests.length });
  announce(stageLine(run), MAP_BY_ID[mapId].name);
}

/** Picks up the run that was left in the middle. It opens paused, so nothing moves until he is ready for it. */
async function resume(partial = false): Promise<void> {
  if (!kept) return menu();
  deadAir = !!kept.run.air;
  mapId = kept.run.map;
  if (!view?.isReady(mapId, kept.run) && !await tuneIn(kept.run, partial, resume)) return;
  if (!view || !kept) return;
  const { run, earned, quests } = kept;
  if (run.overlay.kind === "none") run.overlay = { kind: "pause" };
  enter(view, run, { silver: save.silver - earned, quests });
}

/** Puts a run on screen. `since` is what the save held when it began. */
function enter(view: View, run: GameState, since: typeof before): void {
  opening = true;
  hud.className = "playing";
  syncTouchUi();
  view.live = true;
  game = run;
  if(choices.gameplay)track(run);
  frame = requestAnimationFrame(loop);
  before = since;
  kept = null;
  savedQuests = save.quests.length;
  savedUnlocks = save.unlocks.length;
  news.length = newsUntil = 0;
  view.setOperator(run.charId, SKINS.find((s) => s.charId === run.charId && (run.skin ? s.id === run.skin : s.unlock === "default"))?.color, HATS.find((h) => h.id === run.hat));
  view.enterMap(run);
  view.sync(run);
  last = performance.now();
  playTrack(save.music);
  paintHud();
  bank();
}

/** Writes the save and the run together. Apart, a run picked up later would count the same kills twice. */
function bank(): void {
  if (import.meta.env.DEV && debugSession) return;
  writeSave(save);
  if (!game) return;
  if (game.over || !putAway(game, { earned: save.silver - before.silver, quests: before.quests })) dropRun();
}

/** Back to the title with the run kept for later. Where the browser blocks storage, it is kept for as long as the tab is open. */
function leave(): void {
  if (import.meta.env.DEV && debugSession) return menu();
  if (!game) return;
  bank();
  kept = takeOut() ?? { run: game, earned: save.silver - before.silver, quests: before.quests };
  menu();
}

function keyHints() {
  const keys = [
    [movementLabel(), "Move"], ["Mouse", "Look"], [labelFor("aim"), "Aim"],
    [labelFor("jump"), "Jump"], [labelFor("slide") + " / " + labelFor("alternate"), "Slide"],
    [labelFor("slam"), "Slam"], [labelFor("use"), "Use"], ["Esc", "Pause"],
  ];
  return keys.map(([key, action]) => `<span><kbd>${key}</kbd> ${action}</span>`).join(" ");
}
hud.addEventListener("bindingschange",()=>{
  const hints=hud.querySelector(".hintkeys");
  if (hints) hints.innerHTML=keyHints();
});

function paintHud(): void {
  if (!game) return;
  syncTouchUi();
  hud.innerHTML = `
    <div class="lookzone pad" id="lookzone" aria-hidden="true"></div>
    <div id="flash"></div>
    <div id="banner" role="status"></div>
    <div id="impacts"></div>
    <div class="vitals">
      <div class="field-portrait">${portrait(game.charId,save.skins[game.charId])}</div>
      <div class="identity"><span id="who"></span><span id="level"></span></div>
      <div class="bar health"><i id="hpfill"></i><b>${HeartPulse}<span id="health"></span></b></div>
      <div class="bar guard" id="guard" hidden><i></i><b id="shield"></b></div>
      <div class="bar xp"><i id="xpfill"></i></div>
      <div id="loadout" class="kit"></div>
      <div id="boosts"></div>
    </div>
    <div class="round-status">
      <div class="time"><span id="wave"></span><strong id="clock"></strong><small id="phase"></small><button id="exitLab" hidden>Exit lab</button></div>
      <div id="boss" hidden><span id="bossname"></span><div class="bar"><i></i></div></div>
      <div id="toast" role="status"></div>
    </div>
    <div id="primary-weapon"></div>
    <div class="rightstat">
      <div class="score">${Skull}<span id="kills"></span>${Coins}<span id="gold"></span>
      <button id="pause" aria-label="Pause">${Pause}</button></div>
      <canvas id="minimap" width="240" height="240"></canvas>
    </div>
    <button id="pulse">${RadioTower}<span></span></button>
    <div id="hint"></div>
    <div class="stickzone pad" id="stickzone"></div>
    <div class="stick pad" id="stick"><div class="knob" id="knob"></div><span class="stickhint">MOVE</span></div>
    <div class="hintkeys">${keyHints()}</div><div id="reticle" hidden></div>
    <button class="jump pad" id="jump" aria-label="Jump">${ChevronsUp}<span>JUMP</span></button>
    <button class="use pad" id="use" aria-label="Use">USE</button>
    <button class="slam pad" id="slam" aria-label="Slam">${ChevronsDown}SLAM</button>
    <button class="slide pad" id="slide" aria-label="Slide">${ChevronsRight}SLIDE</button>
    <button class="flex pad" id="flex" aria-label="Brace">BRACE</button>
    <div id="over"></div>`;
  hud.querySelector("#pause")!.addEventListener("click", togglePause);
  bindTapButton(hud.querySelector<HTMLButtonElement>("#pulse")!, () => {
    buzz(15);
    firePulse();
  });
  bindStick();
  bindLook(hud.querySelector<HTMLElement>("#lookzone")!);
  bindHoldButton(hud.querySelector<HTMLButtonElement>("#slide")!, () => setSlide(true), () => setSlide(false));
  const jumpBtn = hud.querySelector<HTMLButtonElement>("#jump")!;
  if (game.charId === "glider") {
    jumpBtn.querySelector("span")!.textContent = "FLOAT";
    jumpBtn.setAttribute("aria-label", "Jump — hold to float");
  }
  bindHoldButton(jumpBtn, () => {
    input.jump = true;
    held.jump = true;
    buzz();
  }, () => {
    held.jump = false;
  });
  bindHoldButton(hud.querySelector<HTMLButtonElement>("#slam")!, () => {
    input.slam = true;
    buzz();
  });
  const flexBtn = hud.querySelector<HTMLButtonElement>("#flex") as HTMLButtonElement;
  flexBtn.style.display = game.charId === "flex" ? "" : "none";
  bindHoldButton(flexBtn, () => {
    input.flex = true;
    buzz();
  });
  hud.querySelector<HTMLButtonElement>("#exitLab")!.onclick = () => {
    if (!game) return;
    const was = listen(game);
    exitLab(game, save);
    respond(game, was);
    settle();
  };
  bindTapButton(hud.querySelector<HTMLButtonElement>("#use")!, () => {
    buzz();
    clickSound();
    useNearby();
  });
  painted = null;
  refreshHud();
}

function useLabel(kind: Interact["kind"]): string {
  switch (kind) {
    case "vendor": return "SHOP";
    case "crypt": return "CRYPT";
    case "cryptexit": return "EXIT";
    case "balance": return "TRADE";
    case "micro": return "SWAP";
    case "challenge": return "FIGHT";
    case "chest":
    case "coffin": return "OPEN";
    case "grave": return "DIG";
    case "bossportal": return "BOSS";
    case "dgrave": return "GRAVE";
    case "secret": return "WAKE";
    case "moai": return "MOAI";
    case "boom": return "BOOMBOX";
    default: return "USE";
  }
}

function refreshHud(): void {
  if (!game) return;
  const g = game;
  const hp = Math.max(0, g.hp);
  const max = finalStat("maxHp", g.stats.maxHp);
  const name = CHARACTERS.find(c => c.id === g.charId)!.name;
  const label = (id: string, value: string) => {
    const el = hud.querySelector<HTMLElement>("#" + id)!;
    if (el.textContent !== value) el.textContent = value;
  };
  label("who", name);
  label("level", g.air ? g.air.perks.length + "/4 PERKS" : "LV " + g.level);
  label("health", Math.ceil(hp) + " / " + Math.round(max));
  const shield = finalStat("shield", g.stats.shield), guard = hud.querySelector<HTMLElement>("#guard")!;
  const returning = g.shield < shield && g.noHitT < SHIELD_DELAY;
  guard.hidden = shield < 1 && g.shield < 1;
  guard.classList.toggle("down", g.shield <= 0);
  guard.classList.toggle("filling", g.shield < shield && !returning);
  // An empty bar fills with the wait instead, so there is always something to watch come back.
  guard.querySelector("i")!.style.width = 100 * (g.shield > 0 ? Math.min(1, g.shield / Math.max(1, shield)) : Math.min(1, g.noHitT / SHIELD_DELAY)) + "%";
  label("shield", g.shield > 0 ? String(Math.ceil(g.shield)) : `Shield in ${Math.max(1, Math.ceil(SHIELD_DELAY - g.noHitT))}s`);
  hud.querySelector<HTMLElement>("#hpfill")!.style.width = Math.min(100, 100 * hp / max) + "%";
  hud.querySelector<HTMLElement>("#xpfill")!.style.width = Math.min(100, 100 * g.xp / xpToNext(g.level)) + "%";
  hud.classList.toggle("danger", hp < max * 0.3);
  const air = g.air;
  const left = air ? air.pending + g.enemies.filter(e => !e.ally && e.hp > 0).length : 0;
  if (air) hud.querySelector<HTMLElement>("#xpfill")!.style.width = 100 * (1 - Math.min(1,left/roundSize(air.round))) + "%";
  const extracting = g.phase === "bossmap" && !g.enemies.some((e) => e.boss && e.hp > 0);
  const fighting = air?.access?.chamber==="active";
  const [wave, time, phase] = air && g.inVault ? (fighting ? ["Containment",String(left),"remaining"] : ["Research lab",countdown(air.rest),"timer paused"])
    : air ? [`Round ${air.round}`, air.rest ? countdown(air.rest) : String(left), air.rest ? "next round" : "remaining"]
    : extracting ? ["Extraction", format(g.swarmT), "reach the portal"]
    : g.phase === "bossmap" ? ["Final boss", format(g.swarmT), "in the arena"]
    : g.inVault ? [g.map==="yard"?"Research lab":"Crypt", format(g.cryptT), "inside"]
    : g.phase === "swarm" ? ["Swarm", format(g.swarmT), "survived"]
    : [`Stage ${g.stage}/${stagesIn(g.map, g.tier)}`, countdown(swarmIn(g)), "until swarm"];
  label("wave", wave);
  label("clock", time);
  label("phase", air && !air.rest ? eventInfo(air.round)?.name ?? phase : phase);
  hud.querySelector<HTMLButtonElement>("#exitLab")!.hidden = fighting || !(g.inVault && g.map === "yard" && g.overlay.kind === "none");
  hud.classList.toggle("settled", g.realT > 8 || g.enemies.length > 6);
  label("kills", String(g.kills));
  label("gold", String(Math.floor(g.gold)) + (air ? " CR" : ""));
  label("hint", fieldHint(g, save, touchUi));
  if (g.charId === "flex") {
    const brace = hud.querySelector<HTMLButtonElement>("#flex")!;
    brace.disabled = g.flexCd > 0;
    label("flex", brace.disabled ? Math.ceil(g.flexCd) + "s" : "BRACE");
  }
  const kit = hud.querySelector<HTMLElement>("#loadout")!;
  const key = [...g.weapons, ...g.tomes].map(item => item.id + ":" + item.level).join();
  if (kit.dataset.key !== key) {
    kit.dataset.key = key;
    const primary = g.weapons[0];
    hud.querySelector<HTMLElement>("#primary-weapon")!.innerHTML = primary
      ? `${illustration(primary.id,true)}<strong>${WEAPON_BY_ID[primary.id].name}</strong><b>LV ${primary.level}</b>` : "";
    const limits = loadoutLimits(g,save);
    kit.innerHTML = kitRow(g.weapons, limits.weapons, true)
      + (air ? "" : kitRow(g.tomes, limits.tomes, false));
  }
  const boosts = ["time","haste","rage","shield","stonks","surge"].filter(id => g.powerT[id]);
  const timers = boosts.map((id) => (id === "surge" ? "10 CR spins" : id === "stonks" && air ? "Double pay" : id) + " " + Math.ceil(g.powerT[id]) + "s"), storm = stormLeft(g);
  if (air?.access) timers.push(air.access.powered ? "Power on" : "Power off");
  if (air?.experimentalSpins) timers.push("Experimental ×" + air.experimentalSpins);
  if (storm > 0) timers.push(`sandstorm ${Math.ceil(storm)}s`);
  label("boosts", timers.join("  ·  "));
  const rebound = canRebound(g) || g.diving;
  const jumpButton = hud.querySelector<HTMLButtonElement>("#jump")!;
  jumpButton.classList.toggle("boost", !!rebound);
  const action = rebound ? "BOOST" : g.charId === "glider" ? "FLOAT" : "JUMP";
  const caption = jumpButton.querySelector("span")!;
  if (caption.textContent !== action) caption.textContent = action;
  const pulse = hud.querySelector<HTMLButtonElement>("#pulse")!;
  pulse.disabled = g.signal < 100;
  pulse.classList.toggle("ready", !pulse.disabled);
  pulse.querySelector("span")!.textContent = (touchUi ? "" : `[${labelFor("pulse")}] `) + (pulse.disabled ? Math.floor(g.signal) + "%" : "Pulse");
  const useBtn = hud.querySelector<HTMLButtonElement>("#use");
  if (useBtn) {
    const target = g.overlay.kind === "none" ? useTarget(g) : null;
    const next = !g.inVault && !target && !!air?.rest && g.overlay.kind === "none";
    useBtn.classList.toggle("show", target !== null || next);
    if (next) {
      useBtn.textContent = "NEXT";
      useBtn.setAttribute("aria-label","Start next round");
    }
    if (target) {
      const text = target.kind === "control" ? target.action==="breaker" ? "POWER" : target.action==="chamber" ? "FIGHT" : "OPEN"
        : target.kind === "station" ? target.service === "box" ? "SPIN" : target.service === "amp" ? "AMP" : "PERK" : target.kind==="device"
        ? { launch:"LAUNCH", line:"RIDE", breach:"BREACH", tunnel:"ENTER", lift:"LIFT", cache:"BUY", fuel:"BLAST", fuse:"POWER", coil:"STUN" }[target.system]
        : useLabel(target.kind);
      if (useBtn.textContent !== text) {
        useBtn.textContent = text;
        useBtn.setAttribute("aria-label", text);
      }
    }
  }
  const boss = g.enemies.find(e => e.boss && e.hp > 0) ?? g.enemies.find(e => e.miniboss && e.hp > 0);
  const meter = hud.querySelector<HTMLElement>("#boss")!;
  meter.hidden = !boss;
  if (boss) {
    const { left, marks } = bossLife(boss, g.map, g.bossPhase), bar = meter.querySelector<HTMLElement>(".bar")!;
    const phase = marks.length ? ` · P${g.bossPhase + 1}` : "";
    label("bossname", `${bossName(boss.kind, g.map, g.stage)}${phase} · ${Math.ceil(boss.hp).toLocaleString()} HP`);
    if (bar.childElementCount !== marks.length + 1) bar.innerHTML = "<i></i>" + marks.map((at) => `<u style="left:${100 * at}%"></u>`).join("");
    bar.querySelector("i")!.style.width = 100 * left + "%";
  }
  const busy = g.overlay.kind !== "none";
  hud.classList.toggle("busy", busy);
  if (busy) resetStick();
  const radar = hud.querySelector<HTMLCanvasElement>("#minimap")?.getContext("2d");
  if (radar) drawRadar(radar, g);
  headline(!!boss?.boss && Math.hypot(boss.x - g.px, boss.z - g.pz) < 24);
  if (g.over) conclude(g);
  if (g.overlay !== painted && performance.now() >= curtain) {
    painted = g.overlay;
    paintOverlay();
  }
}

/** Banks the run at once, then gives its last second to the view before the report comes up. */
function conclude(g: GameState): void {
  if (curtain) return;
  curtain = performance.now() + (g.overlay.kind === "won" ? 1500 : 1200);
  endRun(g, save);
  finished(g,save.silver-before.silver);
  bank();
  stopTrack();
}

let flashUntil = 0;
/** Lights the edge of the screen: red for HP, cyan when a shield took the hit. The side it came from is brightest. */
function flash(g: GameState, color: string): void {
  const el = hud.querySelector<HTMLElement>("#flash"), now = performance.now();
  if (!el || !preferences.effects || now < flashUntil) return;
  flashUntil = now + 220;
  const from = g.hurtFrom ? onRadar(g.hurtFrom.x - g.px, g.hurtFrom.z - g.pz, g.camYaw) : [0, 0];
  const far = Math.hypot(...from) || 1;
  el.style.color = color;
  el.style.setProperty("--x", 50 - 26 * from[0] / far + "%");
  el.style.setProperty("--y", 55 - 22 * from[1] / far + "%");
  el.animate([{ opacity: .7 }, { opacity: 0 }], { duration: 380, easing: "ease-out" });
}

/** The line on its way across the view. A slow frame holds it up, so ask it, not a clock, whether it is over. */
let banner: Animation | undefined;
/** A line across the view for the moments that change a run. */
function announce(kicker: string, title: string, tone = ""): void {
  const el = hud.querySelector<HTMLElement>("#banner");
  if (!el) return;
  el.className = tone;
  el.innerHTML = `<small>${kicker}</small><b>${title}</b>`;
  banner?.cancel();
  const wide = preferences.effects ? "scaleX(1.16)" : "none";
  banner = el.animate([
    { opacity: 0, transform: `translate(-50%,0) ${wide}` },
    { opacity: 1, transform: "translate(-50%,0)", offset: .09 },
    { opacity: 1, transform: "translate(-50%,0)", offset: .8 },
    { opacity: 0, transform: "translate(-50%,0)" },
  ], { duration: 2600, easing: "ease-out" });
}

const stageLine = (g: GameState) => g.air ? `Dead Air · Round ${g.air.round}` : `Stage ${g.stage} of ${stagesIn(g.map, g.tier)}`;

/** Answers whatever changed since `was` with sound and, for the big moments, a banner. A key press acts between two
 *  frames, so it has to call this itself or the loop never notices what it set off. */
function respond(g: GameState, was: Heard): void {
  const heard = cues(was, listen(g));
  combatSound(g, heard, was.now);
  herald(g, heard);
}

/** The banner for a cue that has one. */
function herald(g: GameState, heard: Cue[]): void {
  const boss = bossBanner(g, heard);
  if (boss) announce(boss[0], boss[1], `${boss[2]} boss`);
  else if (heard.includes("swarm")) {
    const goal = g.interact.some(it => it.kind === "portal") ? "Portal open"
      : g.map === "fog" ? "Reach the crypt" : g.stageBossUp ? "Defeat the stage boss" : "Find the boss arch";
    if (!g.over) announce("The swarm is here", goal, "threat");
  } else if (heard.includes("breach")) announce("Station 07", "Service hatch breached", "threat");
  else if (heard.includes("travel")) announce(g.inVault ? MAP_BY_ID[g.map].name : stageLine(g), g.inVault ? g.map === "yard" ? "Research lab" : "The crypt" : MAP_BY_ID[g.map].name);
}

/** Quests finished during the run and waiting for their turn under the clock, then the ones on show. */
const news: QuestDef[] = [];
let told: QuestDef[] = [], newsUntil = 0;
/** A banner goes first, and so does a boss close enough to be standing behind the line. */
function headline(boss: boolean): void {
  const now = performance.now(), line = hud.querySelector("#toast")!;
  if (boss || banner?.playState === "running") {
    // Cut off before anyone could read it, so it waits for another turn.
    if (now < newsUntil) news.unshift(...told);
    newsUntil = 0;
    line.classList.remove("show");
    return;
  }
  if (now < newsUntil) return;
  line.classList.toggle("show", news.length > 0);
  if (!news.length) return;
  told = news.splice(0);
  const [first, ...rest] = told, opens = unlockName(first.unlock);
  newsUntil = now + 3400;
  line.innerHTML = `<small>Quest complete</small>${first.name}${opens ? `<em>Unlocks ${opens}</em>` : ""}${rest.length ? `<em>and ${rest.length} more</em>` : ""}`;
  questSound();
}

function format(t: number): string {
  const s = Math.floor(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Saves and repaints after a choice. */
function settle(): void {
  bank();
  refreshHud();
}

/** Puts one choice on a panel. The number keys press the same buttons, in the same order. */
function addPick(list: Element, rarity: string, choice: Choice, take: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = `card pick ${rarity}`;
  b.innerHTML = cardBody(choice, list.children.length + 1);
  b.disabled = !!choice.blocked;
  b.onclick = () => {
    take();
    settle();
  };
  list.append(b);
  return b;
}

/** Refresh, skip and banish have a few uses per run, and each use costs more gold than the last.
 *  The button is always there: locked, spent or too dear, it stays on the panel and says why. */
function rationed(id: "refresh" | "skip" | "banish", runs: number, used: number, act: () => void): HTMLButtonElement {
  const total = (save.shop[id] ?? 0) + Number(save.runs >= runs), left = total - used, cost = rsbGoldCost(used);
  const b = document.createElement("button");
  b.className = "card";
  b.id = id;
  b.disabled = left <= 0 || (game?.gold ?? 0) < cost;
  b.innerHTML = `${id}<small>${!total ? `Unlocks after ${runs} runs` : left <= 0 ? "None left" : `${left} left${cost ? ` · ${cost} gold` : ""}`}</small>`;
  b.onclick = act;
  return b;
}

/** How long a panel that opens by itself ignores presses. It can come up under a thumb on its way to Jump,
 *  a number key pressed twice, or the cursor the pointer lock just let go of in the middle of the screen. */
const SETTLE_MS = 400;

/** Swallows every press on a panel until it has been on screen for `ms`. Taps, clicks, Enter or Space on a
 *  focused button, and the number keys (which call .click()) all arrive as a click, so one capturing listener
 *  above every button covers them. `inert` would not: it blocks the pointer but leaves .click() working. */
function holdPresses(panel: HTMLElement, ms: number): void {
  const from = performance.now() + ms;
  panel.addEventListener("click", (e) => {
    if (performance.now() >= from) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true });
}

function paintOverlay(): void {
  if (!game) return;
  const g = game, o = g.overlay;
  const root = hud.querySelector("#over");
  if (!root) return;
  freePointer(o.kind !== "none");
  if (o.kind === "none") {
    root.innerHTML = "";
    return;
  }
  const on = (sel: string, act: () => void) => root.querySelector(sel)!.addEventListener("click", act);
  if (o.kind === "pause") {
    stopTrack();
    const totals = (["damage", "attackSpeed", "moveSpeed", "xpGain"] as const).map((id) =>
      `<span>${statName(id)}<b>${Math.round(100 * finalStat(id, g.stats[id]))}%</b></span>`).join("");
    const carried = ITEMS.filter((item) => g.items[item.id] > 0).map((item) =>
      `<div class="${item.rarity}"><b>${item.name}${g.items[item.id] > 1 ? " ×" + g.items[item.id] : ""}</b><span>${describeItem(item, g.items[item.id])}</span></div>`).join("");
    root.innerHTML = `<div class="panel pause"><h2>Paused</h2>
      <p class="muted">${CHAR_BY_ID[g.charId].name} · LV ${g.level} · ${MAP_BY_ID[g.map].name} · ${stageLine(g)}</p>
      ${g.air ? `<p>${g.air.perks.map(i=>perks[i].name).join(" · ") || "No perks"} · Best round ${save.counters.airRound ?? 0}</p>` : ""}
      <div class="scroller">
        ${g.air?.access ? `<p>Power ${g.air.access.powered ? "online" : "offline"} · ${g.air.access.open.length}/4 gates open</p>
        <p>${g.air.access.open.map(key=>wings[key].name).join(" · ") || "Courtyard"} · Containment ${g.air.access.chamber}</p>` : ""}
        ${loadout(g)}
        <div class="totals">${totals}</div>
        ${carried ? `<div class="inventory">${carried}</div>` : ""}
        ${settingsRows()}
      </div>
      <div class="row tools"><button id="ok" class="card">Resume</button><button id="leave" class="card">Save and quit</button><button id="quit" class="card">Abandon run</button></div></div>`;
    bindSettings(root, optionChanged);
    on("#ok", togglePause);
    on("#leave", leave);
    const quit = root.querySelector<HTMLButtonElement>("#quit")!;
    quit.addEventListener("click", () => {
      quit.textContent = "Lose its silver?";
      quit.addEventListener("click", () => {
        if (import.meta.env.DEV && debugSession) return menu();
        writeSave(save);
        dropRun();
        menu();
      }, { once: true });
    }, { once: true });
  } else if (o.kind === "station" || o.kind === "roll") {
    const roll = o.kind === "roll" ? o : null;
    const perk = o.kind === "station" && typeof o.service === "number" ? perks[o.service] : null;
    root.innerHTML = `<div class="panel air-shop"><h3>${roll ? "Mystery Box" : "Station 07"} · ${g.gold} credits</h3>
      <h2>${roll ? grades[roll.grade] : perk?.name ?? "Weapon Amplifier"}</h2>
      <div class="picks"></div><button class="card" id="no">${roll ? "Leave weapon" : "Leave"}</button></div>`;
    const list = root.querySelector(".picks")!;
    on("#no", () => { g.overlay = {kind:"none"}; settle(); });
    if (roll) {
      const owned = g.weapons.find(w => w.id === roll.id);
      const full = !owned && g.weapons.length >= loadoutLimits(g,save).weapons;
      const title = root.querySelector("h2")!;
      const reveal = () => {
        title.textContent = grades[roll.grade] + " · " + WEAPON_BY_ID[roll.id].name;
        const rarity = ["common","uncommon","rare","epic","legendary","legendary"][roll.grade];
        chestSound("item",rarity);
        const bonus = roll.grade*30 + (owned ? 35 : 0);
        const effect = [experimentEffects[roll.id], bonus ? "+"+bonus+"% base damage" : "Standard issue", roll.grade >= 3 ? (WEAPON_BY_ID[roll.id].usesQty ? "+1 projectile" : "+30% size") : ""].filter(Boolean).join(" · ");
        const slots = full ? g.weapons : [null];
        slots.forEach((w,i) => addPick(list,rarity,{
          art:illustration(w?.id ?? roll.id,true), kicker:w ? "Replace" : owned ? "Upgrade duplicate" : "Equip",
          name:WEAPON_BY_ID[w?.id ?? roll.id].name, effect,
        },()=>takeRoll(g,full ? i : g.weapons.length,save)));
      };
      if (!preferences.effects) reveal();
      else {
        let ticks = 0;
        const spin = () => {
          if (!title.isConnected || g.overlay !== roll) return;
          if (++ticks > 8) return reveal();
          title.textContent = WEAPON_BY_ID[arsenal[Math.floor(Math.random()*arsenal.length)]].name;
          chestSound("tick","common");
          setTimeout(spin,55 + ticks*12);
        };
        spin();
      }
    } else if (perk && o.kind === "station" && typeof o.service === "number") {
      const a = g.air!;
      addPick(list,"rare",{art:HeartPulse, kicker:`${a.perks.length}/4 perks`,name:perk.price+" credits",effect:perk.effect,
        blocked:a.perks.includes(o.service) ? "Equipped" : a.perks.length >= 4 ? "Perks full" : g.gold < perk.price ? "Insufficient credits" : undefined},()=>buyStation(g,0));
    } else {
      g.weapons.forEach((w,i)=>{
        const tier = w.amp ?? 0, cost = ampPrices[tier];
        addPick(list,"epic",{art:illustration(w.id,true), kicker:cost ? `Tier ${tier+1} · ${cost} credits` : "Tier 3", name:WEAPON_BY_ID[w.id].name,
          effect:ampEffects[tier] ?? "Fully amplified",blocked:!cost ? "Maximum" : g.gold < cost ? "Insufficient credits" : undefined},()=>buyStation(g,i));
      });
    }
  } else if (o.kind === "level") {
    const limits = loadoutLimits(g, save);
    root.innerHTML = `<div class="panel"><h3>Level ${g.level}</h3><h2>Choose an upgrade</h2>
      <div class="kit">${kitRow(g.weapons, limits.weapons, true)}${kitRow(g.tomes, limits.tomes, false)}</div>
      <div class="picks" id="offers"></div><div class="row tools" id="tools"></div></div>`;
    const panel = root.querySelector<HTMLElement>(".panel")!, list = panel.querySelector("#offers")!;
    let banishing = false;
    o.offers.forEach((offer, i) => {
      const weapon = offer.kind === "weapon" || offer.kind === "newWeapon";
      const owned = (weapon ? g.weapons : g.tomes).find((row) => row.id === offer.id);
      const rank = (owned?.level ?? 0) + 1;
      const slot = document.createElement("div");
      list.append(slot);
      const pick = addPick(slot, offer.rarity, {
        art: illustration(offer.id, weapon),
        kicker: `${offer.rarity} · ${owned ? "Level " + rank : weapon ? "New weapon" : "New tome"}`,
        name: (weapon ? WEAPON_BY_ID : TOME_BY_ID)[offer.id].name,
        effect: [describeOffer(offer), boostPreview(g,offer,rank)].filter(Boolean).join(" · "),
      }, () => (banishing ? banishOffer(g, i, save) : pickOffer(g, i, save)));
      pick.querySelector("kbd")!.textContent = String(i + 1);
    });
    const tools = [
      rationed("refresh", 6, g.refreshUsed, () => { refreshOffers(g, save); settle(); }),
      rationed("skip", 3, g.skipUsed, () => { skipOffer(g, save); settle(); }),
      rationed("banish", 9, g.banishUsed, () => {
        banishing = !banishing;
        panel.classList.toggle("banishing", banishing);
        panel.querySelector("h2")!.textContent = banishing ? "Banish which one?" : "Choose an upgrade";
      }),
    ];
    panel.querySelector("#tools")!.append(...tools);
  } else if (o.kind === "chest") {
    const item = ITEM_BY_ID[o.item], count = (g.items[item.id] ?? 0) + 1;
    root.innerHTML = `<div class="panel ${item.rarity}"><h3 class="rarity">${item.rarity}${count > 1 ? ` · You will have ${count}` : ""}</h3>
      <h2>${item.name}</h2><p class="itemstats">${describeItem(item, count)}</p>
      <div class="row tools" id="tools"><button class="card" id="ok">Take<kbd>Enter</kbd></button></div></div>`;
    on("#ok", () => {
      closeOverlay(g, save);
      settle();
    });
    root.querySelector("#tools")!.append(rationed("banish", 9, g.banishUsed, () => { banishChest(g, save); settle(); }));
    revealChest(root, item.rarity, item.id, o.pool ?? [], step => chestSound(step, item.rarity));
  } else if (o.kind === "moai") {
    root.innerHTML = `<div class="panel"><h3>${o.golden ? "Gold Moai · Legendary items" : "Moai"}</h3><h2>Pick one item</h2><div class="picks" id="st"></div></div>`;
    o.items.forEach((row, i) => {
      const item = ITEM_BY_ID[row.id], owned = g.items[row.id] ?? 0;
      addPick(root.querySelector("#st")!, row.rarity, {
        art: illustration(row.id, false),
        kicker: row.rarity + (owned ? ` · You have ${owned}` : ""),
        name: item.name,
        effect: describeItemOffer(item, owned),
      }, () => {
        pickMoai(g, i, save);
        closeOverlay(g, save);
      });
    });
  } else if (o.kind === "stats") {
    root.innerHTML = `<div class="panel"><h3>${g.air ? `Round ${g.air.round} clear` : o.golden ? "Gold relay · Legendary stats" : "Relay online · Pulse recharged"}</h3><h2>Pick one stat</h2><div class="picks" id="st"></div></div>`;
    o.offers.forEach((offer, i) => {
      const now = g.stats[offer.stat];
      addPick(root.querySelector("#st")!, offer.rarity, {
        art: statArt(offer.stat),
        kicker: offer.rarity,
        name: describeStatOffer(offer.stat, offer.rarity, g.items.wrench ?? 0),
        effect: `Now ${statValue(offer.stat, finalStat(offer.stat, now))}`,
      }, () => pickStat(g, i));
    });
  } else if (o.kind === "balance") {
    root.innerHTML = `<div class="panel"><h3>Balance shrine</h3><h2>Take the trade?</h2><div class="picks">${tradeCards(g, o.trade.up, o.trade.down)}</div>
      <div class="row tools"><button class="card" id="ok">Accept</button><button class="card" id="no">Leave</button></div></div>`;
    on("#ok", () => {
      acceptBalance(g);
      settle();
    });
    on("#no", () => {
      closeOverlay(g, save);
      settle();
    });
  } else if (o.kind === "vendor") {
    root.innerHTML = `<div class="panel"><h3>${Coins} ${Math.floor(g.gold)} gold</h3><h2>Black market</h2><p class="muted">One sale, then the vendor packs up.</p>
      <div class="picks" id="vd"></div><div class="row tools"><button class="card" id="no">Leave</button></div></div>`;
    for (const { id, price } of o.stock) {
      const item = ITEM_BY_ID[id], owned = g.items[id] ?? 0;
      addPick(root.querySelector("#vd")!, item.rarity, {
        art: illustration(id, false),
        kicker: item.rarity + (owned ? ` · You have ${owned}` : ""),
        name: item.name,
        effect: describeItemOffer(item, owned),
        ...(owned >= item.cap ? { blocked: "Carrying the limit" } : costOf(price, g.gold)),
      }, () => buyVendor(g, id, price, save));
    }
    on("#no", () => {
      closeOverlay(g, save);
      settle();
    });
  } else if (o.kind === "dead" || o.kind === "won") {
    const won = o.kind === "won";
    const cause = won ? "" : causeOfDeath(g.hurtBy, g.map, g.stage);
    const done = save.quests.slice(before.quests).map((id) => QUESTS.find((q) => q.id === id)!).filter(Boolean);
    root.innerHTML = `<div class="panel debrief">
      <article class="scroller"><header>${RadioTower} ${MAP_BY_ID[g.map].name} · After action</header>
      <h2>${won ? "Extracted" : "Overrun"}</h2>
      <p>${CHAR_BY_ID[g.charId].name} · ${stageLine(g)} · ${format(g.realT)}${cause ? `<br>Lost to <b>${cause}</b>` : ""}</p>
      <div class="results"><span><b>${g.kills.toLocaleString()}</b>Kills</span><span><b>${g.level}</b>Level</span>${g.air ? `<span><b>${g.air.spins}</b>Spins</span><span><b>${save.counters.airRound}</b>Best round</span>` : `<span><b>${g.chargesDone}</b>Relays</span><span><b>${g.chestsOpened}</b>Chests</span>`}</div>
      <h3>${Coins} +${Math.max(0, Math.floor(save.silver - before.silver))} silver</h3>
      ${done.length ? `<h3>${ClipboardList} Quests completed</h3>${done.map((q) => missionRow(q)).join("")}` : ""}
      ${loadout(g)}</article>
      <div class="row tools"><button class="card go" id="retry">Deploy again</button><button class="card" id="no">Return to base</button></div></div>`;
    on("#retry", () => { menu(); void deploy(); });
    on("#no", menu);
  }
  if (o.kind === "level" || o.kind === "stats") holdPresses(root.querySelector<HTMLElement>(".panel")!, SETTLE_MS);
}

/** A locked pointer cannot click a card. Panels let go of it, and play takes it back. */
let relock = false;
function freePointer(panel: boolean): void {
  if (panel && document.pointerLockElement) {
    relock = true;
    document.exitPointerLock();
  } else if (!panel && relock) {
    relock = false;
    lockPointer();
  }
}

function lockPointer(): void {
  // Browsers refuse this without a recent click, and older ones return nothing.
  void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
}

/** Instant actions fire on pointerdown (no tap delay while a horde is closing in).
 *  A click that follows within 600ms is the same tap, ignored; a click with no
 *  preceding pointerdown (synthetic/assistive) still fires once. */
function bindTapButton(btn: HTMLButtonElement, action: () => void): void {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    btn.classList.add("pressed");
    action();
  });
  // Keyboard and assistive activation have no preceding pointer press.
  btn.addEventListener("click", (e) => {
    if (e.detail === 0) action();
  });
  const release = () => btn.classList.remove("pressed");
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("lostpointercapture", release);
}

/** Held actions (jump/float, slam, flex): down fires, up/cancel releases even off-button. */
function bindHoldButton(btn: HTMLButtonElement, down: () => void, up?: () => void): void {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    capture(btn, e);
    btn.classList.add("pressed");
    down();
  });
  const release = () => {
    btn.classList.remove("pressed");
    up?.();
  };
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("lostpointercapture", release);
}

let stickPointer: number | null = null;
let stickOx = 0;
let stickOy = 0;

function resetStick(all = true): void {
  stickPointer = null;
  if (all) {
    releaseActions();
    resetTouch();
  }
  input.mx = 0;
  input.mz = 0;
  const stick = hud.querySelector<HTMLDivElement>("#stick");
  const knob = hud.querySelector<HTMLDivElement>("#knob");
  if (knob) knob.style.transform = "";
  if (stick) {
    stick.classList.remove("active");
    stick.style.left = "";
    stick.style.top = "";
    stick.style.bottom = "";
  }
  if (all) hud.querySelectorAll<HTMLButtonElement>(".pad.pressed").forEach((b) => b.classList.remove("pressed"));
}

function bindStick(): void {
  const zone = hud.querySelector<HTMLDivElement>("#stickzone");
  const stick = hud.querySelector<HTMLDivElement>("#stick");
  const knob = hud.querySelector<HTMLDivElement>("#knob");
  if (!zone || !stick || !knob) return;
  let max = 44;
  const set = (cx: number, cy: number) => {
    const v = stickVector(cx - stickOx, cy - stickOy, max);
    knob.style.transform = `translate(-50%,-50%) translate(${v.ox}px,${v.oy}px)`;
    input.mx = v.mx;
    input.mz = v.mz;
  };
  const end = (e: PointerEvent) => {
    if (stickPointer !== e.pointerId) return;
    resetStick(false);
  };
  zone.onpointerdown = (e) => {
    if (stickPointer !== null || !touchUi) return;
    e.preventDefault();
    capture(zone, e);
    stickPointer = e.pointerId;
    const half = stick.offsetWidth / 2;
    max = Math.max(24, half - knob.offsetWidth / 2);
    stickOx = e.clientX;
    stickOy = e.clientY;
    stick.classList.add("active");
    stick.style.left = `${stickOx - half}px`;
    stick.style.top = `${stickOy - half}px`;
    stick.style.bottom = "auto";
    set(e.clientX, e.clientY);
  };
  zone.onpointermove = (e) => {
    if (stickPointer === e.pointerId) set(e.clientX, e.clientY);
  };
  zone.onpointerup = end;
  zone.onpointercancel = end;
  zone.onlostpointercapture = end;
}

function togglePause(): void {
  if (!game || game.over) return;
  if (game.overlay.kind === "none") game.overlay = { kind: "pause" };
  else if (game.overlay.kind === "pause") {
    game.overlay = { kind: "none" };
    playTrack(save.music);
  }
  else if (game.overlay.kind === "roll" || game.overlay.kind === "station") game.overlay = {kind:"none"};
  else return;
  releaseAll();
  resetTouch();
  refreshHud();
}

/** Another window, another app, or a locked phone. The run waits, and is stored in case he never comes back to this page. */
function lookAway(): void {
  releaseAll();
  resetTouch();
  resetStick();
  if (game?.overlay.kind === "none") togglePause();
  else stopTrack();
  if (game) bank();
}
window.addEventListener("blur", lookAway);
// A phone that puts the browser away sends this and nothing else, and may then drop the page without another word.
document.addEventListener("visibilitychange", () => { if (document.hidden) lookAway(); });
window.addEventListener("focus", () => {
  if (game && !game.over && game.overlay.kind !== "pause") playTrack(save.music);
  else if (!game && hud.classList.contains("home")) titleTrack();
});
window.addEventListener("keydown", (e) => {
  if(document.querySelector("dialog[open]")) return;
  if(e.key==="F3"){e.preventDefault();if(!e.repeat)toggleStats();return;}
  if (e.target instanceof HTMLSelectElement) return;
  if (!game) {
    const actions = [...hud.querySelectorAll<HTMLButtonElement>("nav .action")];
    if (e.key === "Escape") hud.querySelector<HTMLButtonElement>("#back")?.click();
    enableSound();
    if (!actions.length) return pageKeys(e);
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (step && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      const index = Math.max(0, actions.findIndex(a => a.classList.contains("on")));
      const next = actions[(index + step + actions.length) % actions.length];
      select(next);
      next.focus();
    }
    if (!e.repeat && e.key === "Enter" && document.activeElement === document.body) (actions.find(a => a.classList.contains("on")) ?? actions[0]).click();
    return;
  }
  if (e.key === "Escape" && !e.repeat) return togglePause();
  if (game.overlay.kind !== "none") {
    if (e.key === "Enter" && game.overlay.kind === "chest") {
      e.preventDefault();
      if (e.repeat) return;
      const skip = hud.querySelector<HTMLButtonElement>("#skip-spin");
      const action = hud.querySelector<HTMLButtonElement>("#banish:focus") ?? hud.querySelector<HTMLButtonElement>("#ok");
      (skip ?? action)?.click();
    }
    const pick = digit(e);
    if (pick && !e.repeat) hud.querySelectorAll<HTMLButtonElement>("button.pick")[pick - 1]?.click();
    return;
  }
  if (e.altKey || e.metaKey) return;
  if (actionFor(keyName(e)) || claimsShortcut(e)) e.preventDefault();
  if (e.repeat) return;
  act(pressKey(e));
});
function act(action: ReturnType<typeof pressKey>) {
  if (action === "pulse") firePulse();
  if (action === "use") useNearby();
}
/** Turns the camera by a drag in pixels, from the mouse or a thumb. */
function turn(g: GameState, dx: number, dy: number): void {
  const speed = levels.look / 100;
  g.camYaw -= dx * .005 * speed;
  g.lookPitch = Math.max(-.45, Math.min(.45, g.lookPitch - dy * .004 * speed));
}
window.addEventListener("keyup", releaseKey);
window.addEventListener("mousemove", (e) => {
  if (!game || game.overlay.kind !== "none" || touchUi) return;
  if (document.pointerLockElement !== canvas && !(e.buttons & 3)) return;
  turn(game, e.movementX, e.movementY);
});
canvas.addEventListener("contextmenu",e=>e.preventDefault());
canvas.addEventListener("mousedown", e => {
  if (game?.overlay.kind !== "none" || touchUi) return;
  e.preventDefault();
  if (e.button === 0) {
    if (!document.pointerLockElement) lockPointer();
  } else act(pressKey({key:"mouse"+e.button,code:""}));
});
window.addEventListener("mouseup",e=>releaseKey({key:"mouse"+e.button,code:""}));
// Esc frees a locked pointer without telling the page about the key, so losing the lock is the pause.
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement || game?.overlay.kind !== "none") return;
  relock = true;
  togglePause();
});
window.addEventListener("pagehide", bank);
window.addEventListener("beforeunload", (e) => {
  bank();
  // Ctrl+W while sliding forward closes the tab. Ask first, but only when that is what just happened.
  if (game && !game.over && input.slide) e.preventDefault();
});

let last = performance.now();
let hudTick = 0;
/** How far time slows, and until when. */
const SLOW = .35;
let slowUntil = 0;
let savedQuests = save.quests.length;
let savedUnlocks = save.unlocks.length;
let frame = 0;
let debugFrame: ((view: View, frameMs: number, updateMs: number) => void) | undefined;
function loop(now: number): void {
  // Asked for first, so one bad frame cannot stop the game for good.
  frame = requestAnimationFrame(loop);
  if (!game || !view || preferences.economy && now - last < 1000/30 - 1) return;
  const slowed = now < slowUntil ? SLOW : 1;
  const frameMs = now - last;
  const elapsed = Math.max(0, Math.min(0.35, frameMs / 1000)) * slowed;
  view.slowed = slowed;
  last = now;
  if (game && !game.over && game.overlay.kind !== "pause" && document.hasFocus()) breathe(game.inVault ? "inside" : game.map, view.weather);
  if (game && game.overlay.kind === "none") {
    const updateStart=performance.now();
    const look = consumeLook();
    turn(game, look.dx, look.dy);
    const {mx,mz} = worldMovement(game.camYaw);
    hud.querySelector<HTMLElement>("#reticle")!.hidden = !held.aim;
    const hp = game.hp;
    const round = game.air?.round, resting = !!game.air?.rest;
    const was = listen(game);
    let left = elapsed;
    let jump = input.jump;
    let slam = input.slam;
    let flex = input.flex;
    const slide = !!input.slide || readSlide();
    while (left > 0 && game) {
      const slice = Math.min(0.05, left);
      step(game, { mx, mz, aim: held.aim, jump, jumpHeld: held.jump, slam, flex, slide }, slice, save);
      jump = false;
      slam = false;
      flex = false;
      left -= slice;
      if (game.over) break;
    }
    input.jump = false;
    input.slam = false;
    input.flex = false;
    const landed = game.impact?.at !== was.slamAt;
    if (landed || hp > game.hp) buzz(landed ? 28 : 18);
    if (hp > game.hp) flash(game, "#ff3a1f");
    else if (was.shield > game.shield) flash(game, "#5fdcff");
    respond(game, was);
    if (game.air && !game.over) {
      if (round !== game.air.round && game.air.round % 10) {
        const event = eventInfo(game.air.round);
        announce(event?.name ?? "Dead Air", "Round " + game.air.round, event ? "threat" : "");
      }
      if (!resting && game.air.rest) {
        if (game.overlay.kind === "none" && !game.fallen.some(f => f.boss)) announce("Round " + round + " clear", eventInfo(game.air.round) ? "Experimental spin ready" : "Resupply");
        bank();
      }
    }
    // Time drags while a boss goes down, and for a beat between his phases.
    const fell = preferences.effects && game.fallen.find((f) => f.boss);
    if (fell) slowUntil = now + (fell.again ? 420 : 900);
    if(choices.gameplay)observe(game,elapsed);
    const updateMs=performance.now()-updateStart;
    view.sync(game, frameMs);
    if (import.meta.env.DEV) debugFrame?.(view, frameMs, updateMs);
    measure(game,view,frameMs,updateMs);
    hudTick += elapsed / slowed;
    if (landed || hudTick > 0.09 || (game.overlay !== painted && game.overlay.kind !== "none")) {
      hudTick = 0;
      refreshHud();
      if (save.quests.length !== savedQuests || save.unlocks.length !== savedUnlocks) {
        news.push(...save.quests.slice(savedQuests).flatMap((id) => QUESTS.filter((q) => q.id === id)));
        savedQuests = save.quests.length;
        savedUnlocks = save.unlocks.length;
        bank();
      }
    }
  } else if (game?.over && painted !== game.overlay) {
    view.sync(game);
    if (now >= curtain) refreshHud();
  } else if (game) view.repaint(game);
}

// Capture tools that explicitly poll readiness need a prepared scene before they drive the game.
const warming = new Set<MapId>();
function captureReady(map: MapId) {
  if (view?.isReady(map)) return true;
  if (!warming.has(map)) {
    warming.add(map);
    startEngine().then(v=>v.prepare(map)).catch(console.error).finally(()=>warming.delete(map));
  }
  return false;
}
(window as unknown as { __df: () => { game: GameState | null; save: SaveData; ready: boolean } }).__df = () => ({
  game,
  save,
  get ready() { return captureReady(mapId); },
});

/** One line over whatever is on screen. It lives outside the HUD, which repaints itself constantly. */
function notice(text: string): void {
  const line = document.createElement("div");
  line.className = "notice";
  line.setAttribute("role", "status");
  line.textContent = text;
  line.onclick = () => line.remove();
  document.body.append(line);
  setTimeout(() => line.remove(), 9000);
}
onStorageRefused(() => notice("This browser is blocking saves. You can keep playing, but progress ends with this tab."));

if(new URLSearchParams(location.search).get("benchmark")==="1"){
  Promise.all([startEngine(),import("./benchmark")]).then(([engine,module])=>module.benchmark(engine,hud)).catch(()=>notice("Benchmark interrupted.")).finally(menu);
} else {
  menu();
  // Start downloads during the intro. GLTFLoader uses same-origin fetch credentials.
  if (canPrefetch()) for (const name of [...CORE, ...KIT[mapId].models]) {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "fetch";
    link.crossOrigin = "anonymous";
    link.fetchPriority = "low";
    link.href = modelFile(name);
    document.head.append(link);
  }
  // Let the opening animation finish before spending idle time on the engine.
  setTimeout(() => {
    if (!engine && hud.querySelector(".title-screen")) prefetch();
  }, still.matches ? 100 : 1400);
}

const accountHooks = (): import("./account").Hooks => ({
  save: () => save,
  refresh: () => {
    save=loadSave();
    kept=takeOut();
    deadAir=!!kept?.run.air;
    mapId=kept?.run.map??"yard";
    tier=kept?.run.tier??1;
    charId=kept?.run.charId??"scout";
    challengeId=kept?.run.challenge??null;
    menu();
  },
  notice,
  idle: () => !game && !!document.querySelector("#account"),
  status: (status) => { cloud = status; paintCloud(); },
});
function paintCloud() {
  const button = document.querySelector<HTMLButtonElement>("#account");
  if (!button) return;
  button.dataset.cloud = cloud;
  button.title = { off: "Account · Sign in to save to the cloud", on: "Account · Cloud save on", pending: "Account · Saving to the cloud", conflict: "Account · Your cloud save needs a decision" }[cloud];
  button.setAttribute("aria-label", button.title);
}
async function openAccount(){
  try{
    const account=await import("./account");
    if(game||!document.querySelector("#account"))return;
    await account.open(accountHooks());
  }catch{notice("Account service unavailable. Local play is still available.");}
}
/** A device that used cloud saves before links itself at the menu, without a dialog. */
async function resumeCloud(){
  if(resuming||cloud!=="off"||readStored("df-cloud-menu")!=="yes")return;
  resuming=true;
  try{await (await import("./account")).resume(accountHooks());}
  catch{if(!unreachable)notice("Couldn't reach your cloud save. Playing the guest save for now.");unreachable=true;}
  finally{resuming=false;}
}
try{
  const params=new URLSearchParams(location.search);
  if(params.has("account")){
    params.delete("account");
    history.replaceState(history.state,"",location.pathname+(params.size?"?"+params:"")+location.hash);
    void openAccount();
  }
}catch{}

if (import.meta.env.DEV) void import("./debug").then(({ installDebug }) => {
  debugFrame = installDebug(startEngine, (run, temporary, touch) => {
    if (game && !debugSession) throw new Error("Return to the menu before loading a debug scene");
    debugSession ??= { save, touch: touchUi };
    save = temporary;
    game = run;
    curtain = 0;
    hud.className = "playing";
    setTouchUi(touch);
    view!.live = true;
    paintHud();
  }, refreshHud, () => game && view ? { game, view, controlled: !!debugSession } : null);
});
