import { useSyncExternalStore } from "react";

/** Whether work is saved online by itself. Remembered in this browser; on unless switched off. */
const KEY = "texume-auto-save";
const listeners = new Set<() => void>();
let off: boolean | null = null; // null until read

export function autoSaveOn(): boolean {
  if (off === null)
    try {
      off = localStorage.getItem(KEY) === "off";
    } catch {
      off = false;
    }
  return !off;
}

export function setAutoSave(on: boolean) {
  off = !on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {} // then it lasts until the page is closed
  listeners.forEach((changed) => changed());
}

const watch = (changed: () => void) => {
  listeners.add(changed);
  return () => void listeners.delete(changed);
};

export const useAutoSaveOn = () => useSyncExternalStore(watch, autoSaveOn, () => true);
