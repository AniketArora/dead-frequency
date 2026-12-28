/** Browser storage throws in private tabs, with cookies blocked, and when the quota is full. Every read and
 *  write goes through here so a refusal costs persistence and nothing else: callers keep their own copy in
 *  memory, and the player is told once. */

let refused = false;
let told = false;
let tell: (() => void) | null = null;

function refuse(): void {
  refused = true;
  if (told || !tell) return;
  told = true;
  tell();
}

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    refuse();
    return null;
  }
}

export function writeStored(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    refuse();
    return false;
  }
}

export function dropStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    refuse();
  }
}

/** Registers the one notice. Modules read their settings while loading, so a failure from before this call
 *  still reaches the player. */
export function onStorageRefused(show: () => void): void {
  tell = show;
  if (refused) refuse();
}
