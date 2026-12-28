import type { Input } from "./sim/game";

/** What the player is holding right now. Keyboard, buttons and the touch stick all write here, the loop reads it. */
export const input: Input = { mx: 0, mz: 0, jump: false, slam: false, flex: false, slide: false };
export const keys = new Set<string>();
export const held = { jump: false };

type Key = Pick<KeyboardEvent, "key" | "code">;

/** The letter printed on a key. A Cyrillic or Greek layout has no W, so there it is the letter's usual place. */
export function letter({ key, code }: Key): string {
  const place = /^Key([A-Z])$/.exec(code);
  return (place && !/^[a-z]$/i.test(key) ? place[1] : key).toLowerCase();
}

/** The number on a key, or 0. Shift is the slam, so a held one must not turn a pick of 1 into "!". */
export function digit({ key, code }: Key): number {
  return Number(/^[1-9]$/.test(key) ? key : /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1] ?? 0);
}

const isSlide = (e: Key) => e.key === "Control" || letter(e) === "c";
const isSlam = (e: Key) => e.key === "Shift";

/** Ctrl is a slide key, so Ctrl+S, Ctrl+D and the rest would open browser dialogs in the middle of a run.
 *  The page takes those back. Ctrl+W cannot be taken, which is why C slides as well. */
export function claimsShortcut(e: Key & Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey">): boolean {
  return e.ctrlKey && !e.metaKey && !e.altKey && /^([wasdqefc]|arrow(up|down|left|right))$/.test(letter(e));
}

export function pressKey(e: Key): void {
  if (e.key === " ") {
    input.jump = true;
    held.jump = true;
    return;
  }
  const key = letter(e);
  keys.add(key);
  if (key === "f") input.flex = true;
  if (isSlam(e)) input.slam = true;
  if (isSlide(e)) input.slide = true;
}

export function releaseKey(e: Key): void {
  if (e.key === " ") held.jump = false;
  keys.delete(letter(e));
  if (isSlide(e)) input.slide = keys.has("control") || keys.has("c");
}

/** Lets go of every action. An overlay, a pause or a lost window can swallow the key-up, so nothing may
 *  depend on receiving one. */
export function releaseActions(): void {
  held.jump = false;
  input.jump = input.slam = input.flex = input.slide = false;
}

export function releaseAll(): void {
  keys.clear();
  input.mx = input.mz = 0;
  releaseActions();
}

/** Keyboard and stick combined, in screen space, never longer than 1. */
export function moveInput(): { mx: number; mz: number } {
  let { mx, mz } = input;
  if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
  if (keys.has("d") || keys.has("arrowright")) mx += 1;
  if (keys.has("w") || keys.has("arrowup")) mz -= 1;
  if (keys.has("s") || keys.has("arrowdown")) mz += 1;
  const len = Math.hypot(mx, mz);
  return len > 1 ? { mx: mx / len, mz: mz / len } : { mx, mz };
}
