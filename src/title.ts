import { Backpack, ChevronsRight, CircleHelp, ClipboardList, Coins, Crosshair, Expand, RadioTower, Settings, Shield, Swords } from "lucide-static";

/** `kept` is a line about the run that was left in the middle. Picking it up is then the first thing on offer. */
const actions = (kept?: string) => [
  kept ? ["go", `<span>Resume run<small>${kept}</small></span>`, ChevronsRight] : ["go", "Deploy", ChevronsRight],
  ["setup", kept ? "New run" : "Run setup", Crosshair],
  ["shop", "Armory", Swords],
  ["locker", "Locker", Backpack],
  ["quests", "Quests", ClipboardList],
];

const logo = `<h1 aria-label="Dead Frequency">
  <svg viewBox="0 0 510 226" aria-hidden="true">
    <defs>
      <filter id="wear" x="-4%" y="-6%" width="108%" height="112%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".41 .33" numOctaves="3" seed="41" result="grain"/>
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  8 0 0 0 -4.85" result="holes"/>
        <feComposite in="SourceGraphic" in2="holes" operator="out" result="ink"/>
        <feDisplacementMap in="ink" in2="grain" scale="3" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
    <g fill="currentColor" filter="url(#wear)">
      <text x="1" y="106" font-size="121" textLength="250" lengthAdjust="spacingAndGlyphs">DEAD</text>
      <text x="1" y="210" font-size="113" textLength="502" lengthAdjust="spacingAndGlyphs">FREQUENCY</text>
      <path fill="var(--signal)" d="M265 59l24-2 4-9 4 18 5-30 4 40 6-25 5 5 7-35 5 61 5-36 6 16 6-58 6 95 6-56 4 19 6-38 4 48 6-18 6 3 6-40 5 75 5-47 4 14 7-29 5 45 4-21 6 5 5-14 3 20 5-8 9 2 6-3 5 5 43 2-44 3-6 4-6-4-10 2-5 15-3-15-7 10-5-9-5 27-6-34-4 9-5-8-5 18-4-15-7 41-6-39-5 9-6-6-5 21-4-24-6 14-4-9-8 46-5-44-6 12-6-10-5 28-5-30-5 9-6-6-5 20-5-21-5 7-4-8z"/>
    </g>
  </svg>
</h1>`;

export function titleScreen(operator: string, map: string, tier: number, silver: number, showcase: string, challenge?: string, kept?: string) {
  return `<main class="title-screen">
    <div class="utilities">
      <span title="Silver">${Coins} ${Math.floor(silver).toLocaleString()} <small>Silver</small></span>
      <button id="sound"></button>
      <button id="settings" aria-label="Settings" title="Settings">${Settings}</button>
      <button id="help" aria-label="How to play" title="How to play">${CircleHelp}</button>
      ${document.fullscreenEnabled ? `<button id="fullscreen" aria-label="Toggle fullscreen" title="Toggle fullscreen">${Expand}</button>` : ""}
    </div>
    <div class="title-stack">${logo}${showcase}
      <nav aria-label="Main menu">${actions(kept).map(([id, name, icon]) =>
        `<button id="${id}" class="action">${icon.trim()}${name}</button>`).join("")}</nav>
    </div>
    <footer>
      <div class="legend"><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>Enter</kbd> Select</div>
      <button id="brief" title="Change run setup">${RadioTower} ${map} <i></i> ${Shield} ${operator} <i></i> Tier ${tier}${challenge ? " · " + challenge : ""}</button>
    </footer>
  </main>`;
}

const rows = (list: (readonly [string, string])[]) => `<dl class="controls">${list.map(([key, what]) => `<dt>${key}</dt><dd>${what}</dd>`).join("")}</dl>`;
const key = (...names: string[]) => names.map((n) => `<kbd>${n}</kbd>`).join("");

const slide = "A burst of speed that fades on the flat and lasts downhill";
const slam = "Stuns whatever you land on";
const pulse = "Stuns the crowd around you, once it is full";

const keyboard = [
  [key("WASD"), "Move"],
  [key("Mouse"), "Look. Click the view to lock the pointer"],
  [key("Space"), "Jump. Walkers cannot reach you in the air"],
  [key("Ctrl", "C"), "Slide. " + slide],
  [key("Shift"), "Slam. " + slam],
  [key("Q"), "Pulse. " + pulse],
  [key("E"), "Use the thing beside you"],
  [key("F"), "Brace. Titan only, each one adds damage"],
  [key("1", "2", "3"), "Pick a card"],
  [key("Esc"), "Pause"],
] as const;

const fingers = [
  ["Left side", "Drag to move"],
  ["Right side", "Drag to look"],
  ["Jump", "Walkers cannot reach you in the air"],
  ["Slide", slide],
  ["Slam", slam],
  ["Pulse", pulse],
  ["Use", "Shows up beside shrines and vendors"],
  ["Brace", "Titan only. Each one adds damage"],
] as const;

const symbol = (art: string, color: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${color}" stroke="${color}" stroke-width="0">${art}</svg>`;
const triangle = `<path d="M12 4 21 20H3Z"/>`;
/** The same shapes and colours the radar draws. */
const legend = [
  [symbol(`<circle cx="12" cy="12" r="7" fill="none" stroke-width="4"/>`, "#74ffe6"), "Relay", "Stand inside until it fills. Pick a stat, and your pulse refills."],
  [symbol(`<path d="M5 5h14v14H5z"/>`, "#ffb347"), "Chest", "Walk onto it to buy. Each one costs more than the last."],
  [symbol(triangle, "#a98bff"), "Moai", "Pick one item, free."],
  [symbol(triangle, "#58a9ff"), "Black market", "Sells one item, then packs up. The colour is the rarity."],
  [symbol(triangle, "#ff3a22"), "Red light", "Wakes a boss. It drops a chest."],
  [symbol(`<path d="M12 2 22 12 12 22 2 12Z"/>`, "#fff"), "Way on", "Portal, crypt or boss arch. An arrow on the rim points to one out of range."],
] as const;

export const fieldGuide = (touch: boolean) => `
  <h3>Controls</h3>
  ${rows([...(touch ? fingers : keyboard)])}
  <h3>The run</h3>
  <ol class="brief">
    <li><b>Keep moving.</b> Weapons aim and fire on their own.</li>
    <li><b>Pick up blue XP.</b> Each level offers three upgrades. Level a weapon and any tome together. At shared levels 3, 6, 9 and 12, Overdrive increases weapon damage to 1.5×, 2×, 3× and 4× and widens attacks.</li>
    <li><b>Cross the Yard.</b> Use the arrow pads to launch. Slide in midair to dash once per jump. Ride the north cable to Uplink.</li>
    <li><b>Raid the lab.</b> Switch on the breakers in the western town and along the east road. Take the lift in the southern trench. Bring 20 gold for the weapon locker.</li>
    <li><b>Wake the boss.</b> In Blackout Yard and Dust Relay, find the boss arch and use it when you are ready. In Fog Cemetery, find the key, then the crypt.</li>
    <li><b>Take the portal.</b> It opens when the stage boss falls or the clock runs out. The clock also brings the swarm, so do not wait for it. The last portal leads to the final boss.</li>
  </ol>
  <h3>On the radar</h3>
  <dl class="legendlist">${legend.map(([art, name, what]) => `<dt>${art}</dt><dd><b>${name}</b> ${what}</dd>`).join("")}</dl>
  <h3>Staying alive</h3>
  <ul class="brief">
    <li><b>Slam, then jump.</b> Jump as the slam lands for a higher leap and a burst of speed.</li>
    <li><b>Save the pulse.</b> It stuns the crowd and wipes shots out of the air. Kills and relays refill it.</li>
    <li><b>Break contact.</b> A shield comes back after five seconds without a hit.</li>
  </ul>
  <h3>Between runs</h3>
  <p class="muted">Quests pay silver and unlock gear. Spend silver in the Armory on weapon slots, tome slots and permanent upgrades. You start with two slots of each and can own four.</p>`;
