import { illustration } from "./kit";
import type { ItemRarity } from "./math";

export type ChestCue = "tick" | "rarity" | "item" | "latch";

const supplyCase = `<svg class="case-shell" viewBox="0 0 200 128" stroke="#071218" stroke-width="4" stroke-linejoin="round">
  <ellipse cx="100" cy="118" rx="94" ry="8" fill="#020809" stroke="none" opacity=".65"/>
  <path fill="#233943" d="M7 68 23 43H177L193 68V112L185 119H15L7 112Z"/>
  <path class="well" d="M8 68 24 43H176L192 68Z"/>
  <g class="case-lid">
    <path fill="#ed8732" d="M6 48 24 20H176L194 48V68H6Z"/>
    <path fill="#ffb452" d="M6 48 24 20H176L194 48Z"/>
    <path fill="#314754" d="M48 42 54 25H146L152 42Z"/>
    <path stroke="#ffbe57" stroke-width="6" d="M80 34H120M100 27V41"/>
    <path fill="#101e25" d="M22 68V48L38 20H53L40 48V68ZM178 68V48L162 20H147L160 48V68Z"/>
    <path stroke="#ffe0a2" d="M45 51H155"/>
  </g>
  <path fill="#405662" d="M8 71H192V107H8Z"/>
  <path stroke="#ee9037" stroke-width="6" d="M44 108H156"/>
  <path fill="#112129" d="M20 70H42V119H20ZM158 70H180V119H158Z"/>
  <path fill="#b9c9c4" d="M19 66H43V86H19ZM157 66H181V86H157ZM7 102H24V118H7ZM176 102H193V118H176Z"/>
  <path stroke="#203237" d="M25 73H37M163 73H175"/>
  <path stroke="#a9b5b4" stroke-width="8" d="M72 83V95H128V83"/>
  <path stroke-width="10" d="M80 95H120"/>
</svg>`;

export function reelItems(pool: string[], winner: string) {
  return [...new Set(pool)].filter(id => id !== winner);
}

export function revealChest(root: Element, rarity: ItemRarity, winner: string, pool: string[], cue: (step: ChestCue) => void): void {
  const panel = root.querySelector<HTMLElement>(".panel")!;
  const stage = document.createElement("section");
  stage.className = "decoder";
  stage.setAttribute("aria-hidden", "true");
  const count = { common: 8, rare: 12, epic: 18, legendary: 26 }[rarity];
  stage.innerHTML = `<div class="rays"></div>${supplyCase}<div class="shaft"></div>
    ${Array.from({length: count}, (_, i) => `<i style="--angle:${-78 + 156 * i / (count-1)}deg;--reach:${35 + i * 17 % 42}%;--delay:${i % 5 * 18}ms"></i>`).join("")}
    <div class="prize"></div>`;
  panel.classList.add("drop");
  panel.prepend(stage);
  const prize = stage.querySelector<HTMLElement>(".prize")!;
  const skip = document.createElement("button");
  let timer = 0;
  let done = false;
  function reveal(animate = false) {
    if (done || !panel.isConnected) return;
    done = true;
    window.clearTimeout(timer);
    skip.remove();
    prize.innerHTML = illustration(winner, false);
    panel.classList.remove("spinning");
    stage.className = animate ? "decoder open burst" : "decoder open";
    panel.querySelector<HTMLElement>("#ok")?.focus({ preventScroll: true });
    cue("item");
  }

  // The reveal plays everywhere. Desktops often report reduced motion from an OS performance
  // setting, so skipping it there left PC players with a static case. The stylesheet calms it instead.
  panel.classList.add("spinning");
  skip.type = "button";
  skip.id = "skip-spin";
  skip.innerHTML = "<span>Skip</span>";
  skip.onclick = () => reveal();
  panel.append(skip);
  skip.focus({ preventScroll: true });

  // Preview only eligible alternatives. The simulation owns the roll, even when skipped.
  const items = reelItems(pool, winner);
  const delays = [50, 60, 75, 95, 130];
  const steps = Math.min(items.length, delays.length);
  const roll = (index: number) => {
    if (done || !panel.isConnected) return;
    if (index === steps) return reveal(true);
    prize.innerHTML = illustration(items[index], false);
    cue("tick");
    timer = window.setTimeout(roll, delays[delays.length - steps + index], index + 1);
  };
  cue("latch");
  timer = window.setTimeout(() => {
    if (!panel.isConnected) return;
    stage.classList.add("rolling");
    cue("rarity");
    roll(0);
  }, 460);
}
