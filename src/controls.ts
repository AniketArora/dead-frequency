import { actionFor } from "./bindings";
import type { Input } from "./sim/game";

/** What the player is holding right now. Keyboard, buttons and the touch stick all write here, the loop reads it. */
export const input: Input = { mx: 0, mz: 0, jump: false, slam: false, flex: false, slide: false };
export const keys = new Set<string>();
export const held = { jump: false, aim: false };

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

export function keyName(e: Key): string {
  if (e.key === " ") return "space";
  if (/^Numpad[0-9]$/.test(e.code)) return e.code.toLowerCase();
  if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(-1);
  return letter(e);
}

export function claimsShortcut(e: Key & Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey">): boolean {
  return e.ctrlKey && !e.metaKey && !e.altKey && !!actionFor(keyName(e));
}

export function pressKey(e: Key) {
  const key = keyName(e);
  const action = actionFor(key);
  if (!action) return;
  keys.add(key);
  if (action === "jump") held.jump = input.jump = true;
  if (action === "flex") input.flex = true;
  if (action === "slam") input.slam = true;
  if (action === "slide" || action === "alternate") input.slide = true;
  if (action === "aim") held.aim = true;
  return action;
}

export function releaseKey(e: Key): void {
  const key = keyName(e);
  keys.delete(key);
  const action = actionFor(key);
  if (action === "jump") held.jump = false;
  if (action === "aim") held.aim = false;
  if (action === "slide" || action === "alternate") {
    input.slide = [...keys].some(k => actionFor(k) === "slide" || actionFor(k) === "alternate");
  }
}

/** Lets go of every action. An overlay, a pause or a lost window can swallow the key-up, so nothing may
 *  depend on receiving one. */
export function releaseActions(): void {
  for (const key of keys) {
    const action = actionFor(key);
    if (action !== "left" && action !== "right" && action !== "forward" && action !== "back") keys.delete(key);
  }
  held.aim = held.jump = false;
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
  let left=false, right=false, forward=false, back=false;
  for (const key of keys) {
    switch (actionFor(key)) {
      case "left": left=true; break;
      case "right": right=true; break;
      case "forward": forward=true; break;
      case "back": back=true; break;
    }
  }
  mx += Number(right)-Number(left);
  mz += Number(back)-Number(forward);
  const len = Math.hypot(mx, mz);
  return len > 1 ? { mx: mx / len, mz: mz / len } : { mx, mz };
}

export function worldMovement(yaw:number) {
  const {mx,mz}=moveInput();
  const sin=Math.sin(yaw), cos=Math.cos(yaw);
  return {mx:-mx*cos-mz*sin, mz:mx*sin-mz*cos};
}
