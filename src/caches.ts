import { RadioTower } from "lucide-static";
import type { ItemRarity } from "./math";

type ChestItem = { id: string; name: string };

const TIERS: ItemRarity[] = ["common", "rare", "epic", "legendary"];
/** The dial's twelve sectors, in the order they pass the needle. */
const DIAL: ItemRarity[] = ["rare", "common", "epic", "common", "rare", "common", "legendary", "common", "rare", "common", "epic", "common"];
const DIAL_MS = 750, REEL_STEPS = 14;

export type ChestCue = "tick" | "rarity" | "item";

/** Two spins: the dial stops on a rarity, then the reel stops on an item of that rarity.
 *  The simulation has already rolled both, so skipping and reduced motion change only what is shown. */
export function revealChest(root: Element, rarity: ItemRarity, winner: ChestItem, art: string, pool: ChestItem[], cue: (step: ChestCue) => void = () => {}): void {
  const panel = root.querySelector<HTMLElement>(".panel")!;
  const dial = document.createElement("section");
  dial.className = "decoder";
  dial.innerHTML = `<div class="rotor" aria-hidden="true">${DIAL.map((tier, i) =>
    `<i class="${tier}" style="--angle:${30 * i}deg"><b>${"ⅠⅡⅢⅣ"[TIERS.indexOf(tier)]}</b></i>`).join("")}</div>
    <div class="hub">${RadioTower}</div>`;
  const reel = document.createElement("div");
  reel.id = "chest-reel";
  reel.setAttribute("aria-live", "polite");
  panel.classList.add("drop");
  panel.prepend(dial, reel);
  const rotor = dial.querySelector<HTMLElement>(".rotor")!;
  rotor.style.transform = `rotate(${1080 - DIAL.indexOf(rarity) * 30}deg)`;

  let timer = 0, over = false;
  const reveal = () => {
    if (over) return;
    over = true;
    window.clearTimeout(timer);
    rotor.getAnimations().forEach((spin) => spin.cancel());
    panel.classList.remove("spinning", "tuned");
    dial.classList.add("open");
    dial.innerHTML = art;
    reel.remove();
    panel.querySelector("#skip-spin")?.remove();
    panel.querySelector<HTMLElement>("#ok")?.focus({ preventScroll: true });
    cue("item");
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return reveal();

  panel.classList.add("spinning");
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "card";
  skip.id = "skip-spin";
  skip.textContent = "Skip";
  skip.onclick = reveal;
  panel.append(skip);
  skip.focus({ preventScroll: true });

  const names = reelNames(pool, winner);
  const roll = (step: number) => {
    if (over || !panel.isConnected) return;
    if (step === REEL_STEPS) return reveal();
    reel.textContent = names[step % names.length];
    cue("tick");
    timer = window.setTimeout(roll, reelDelay(step), step + 1);
  };
  rotor.animate([{ transform: "rotate(13deg)" }, { transform: rotor.style.transform }],
    { duration: DIAL_MS, easing: "cubic-bezier(.14,.55,.18,1)" }).onfinish = () => {
    if (over) return;
    // The rest of the panel takes the rarity's colour as the reel starts.
    panel.classList.add("tuned");
    cue("rarity");
    roll(0);
  };
}

/** The other names in the pool, shuffled the same way every time, so the winner only shows at the end. */
export function reelNames(pool: ChestItem[], winner: ChestItem): string[] {
  const others = new Map(pool.map((item) => [item.id, item]));
  if (others.size > 2) others.delete(winner.id);
  others.size || others.set(winner.id, winner);
  return [...others.values()].sort((a, b) => labelHash(a.id) - labelHash(b.id)).map((item) => item.name);
}

const reelDelay = (step: number) => Math.min(150, Math.round(34 * 1.12 ** step));

function labelHash(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}
