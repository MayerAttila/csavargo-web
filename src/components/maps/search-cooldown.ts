import { useSyncExternalStore } from "react";

let deadline = 0;
let code: string | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function searchCooldown() {
  return deadline > Date.now() ? { code } : undefined;
}

function notifyListeners() { listeners.forEach((listener) => listener()); }

function scheduleExpiry() {
  const delay = deadline - Date.now();
  if (delay <= 0) {
    deadline = 0;
    code = undefined;
    notifyListeners();
  } else {
    timer = setTimeout(scheduleExpiry, Math.min(delay, 2_147_483_647));
  }
}

export function pauseMapSearch(seconds: number, errorCode?: string) {
  const next = Date.now() + seconds * 1000;
  if (next <= deadline) return;
  deadline = next;
  code = errorCode;
  clearTimeout(timer);
  scheduleExpiry();
  notifyListeners();
}

export function useSearchPaused() {
  return useSyncExternalStore(subscribe, () => Boolean(searchCooldown()), () => false);
}
