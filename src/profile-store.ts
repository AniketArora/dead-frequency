import { readStored, writeStored, dropStored } from "./storage";

const saveKey = "dead-frequency-save-v1",
  runKey = "dead-frequency-run-v1";
let active: Map<string, string> | undefined;
let changed: ((payload: string) => void) | undefined;
let scheduled = false;

export function snapshot() {
  return JSON.stringify({
    version: 1,
    save: JSON.parse(readProfile(saveKey) ?? "null"),
    run: JSON.parse(readProfile(runKey) ?? "null"),
  });
}
export function attach(payload: string, listener: (payload: string) => void) {
  const record = JSON.parse(payload);
  if (record.version !== 1 || !record.save || /[<>]/.test(payload))
    throw Error("Unsupported save");
  active = new Map([[saveKey, JSON.stringify(record.save)]]);
  if (record.run) active.set(runKey, JSON.stringify(record.run));
  changed = listener;
}
export function readProfile(key: string) {
  return active ? (active.get(key) ?? null) : readStored(key);
}
function notify() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    changed?.(snapshot());
  });
}
export function writeProfile(key: string, value: string) {
  if (!active) return writeStored(key, value);
  active.set(key, value);
  notify();
  return true;
}
export function dropProfile(key: string) {
  if (!active) return dropStored(key);
  active.delete(key);
  notify();
}
