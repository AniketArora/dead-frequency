export type StickVector = {
  mx: number;
  mz: number;
  ox: number;
  oy: number;
};

/** Clamp the knob to the rim and measure every drag from the original press. */
export function stickVector(dx: number, dy: number, max: number, dead = 0.09): StickVector {
  const len = Math.hypot(dx, dy);
  const rim = Math.max(1, max);
  if (len < 1e-4) return { mx: 0, mz: 0, ox: 0, oy: 0 };
  const clamped = Math.min(len, rim);
  const ox = (dx / len) * clamped;
  const oy = (dy / len) * clamped;
  const ratio = clamped / rim;
  if (ratio <= dead) return { mx: 0, mz: 0, ox, oy };
  const scaled = Math.min(1, (ratio - dead) / (.78 - dead));
  return { mx: (dx / len) * scaled, mz: (dy / len) * scaled, ox, oy };
}

export type LookDelta = { dx: number; dy: number };

let slideHeld = false;
let look = { dx: 0, dy: 0 };
let lookPointer: number | null = null;
let lookX = 0, lookY = 0;

/** True while the phone Slide button is held. */
export const readSlide = () => slideHeld;

/** Screen-space look drag since the last call. +dx is right, +dy is down. */
export function consumeLook(): LookDelta {
  const out = look;
  look = { dx: 0, dy: 0 };
  return out;
}

/** Drops a held slide and any pending look. An overlay hides the controls, so their release never arrives. */
export function resetTouch(): void {
  slideHeld = false;
  lookPointer = null;
  look = { dx: 0, dy: 0 };
}

/** Headless probes can send pointer events with no active pointer to capture. */
export function capture(el: Element, e: PointerEvent): void {
  try {
    el.setPointerCapture(e.pointerId);
  } catch { /* the drag still works, it just ends at the element's edge */ }
}

export function setSlide(down: boolean): void {
  slideHeld = down;
}

/** Dragging anywhere on the right side turns the camera. */
export function bindLook(zone: HTMLElement): void {
  const end = (e: PointerEvent) => {
    if (lookPointer === e.pointerId) lookPointer = null;
  };
  zone.addEventListener("pointerdown", (e) => {
    if (lookPointer !== null) return;
    e.preventDefault();
    capture(zone, e);
    lookPointer = e.pointerId;
    lookX = e.clientX;
    lookY = e.clientY;
  });
  zone.addEventListener("pointermove", (e) => {
    if (lookPointer !== e.pointerId) return;
    look.dx += e.clientX - lookX;
    look.dy += e.clientY - lookY;
    lookX = e.clientX;
    lookY = e.clientY;
  });
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);
  zone.addEventListener("lostpointercapture", end);
}
