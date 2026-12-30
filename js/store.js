import { createState, restoreState, dayKey } from './logic.js';

export const KEY = 'nachitica.v1';
export const today = () => dayKey(new Date());

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    return { state: raw ? restoreState(JSON.parse(raw), today()) : createState(), warning: null };
  } catch {
    // Keep the unreadable copy so a later save cannot destroy it.
    try { if (raw) localStorage.setItem(`${KEY}.corrupt`, raw); } catch { /* storage unavailable */ }
    return { state: createState(), warning: raw ? 'Saved data could not be read. A copy was kept.' : 'This browser is not allowing storage. Nothing will be saved.' };
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
