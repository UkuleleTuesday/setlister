// Three quick opens of Settings unlock Developer tools: easy to find if you know,
// unlikely by accident.
export const UNLOCK_OPENS = 3;
export const UNLOCK_WINDOW_MS = 3000;

/** The opens still inside the window once one more lands at `now`. */
export function recentOpens(opens: number[], now: number): number[] {
  return [...opens, now].filter((at) => now - at < UNLOCK_WINDOW_MS);
}

export function unlocks(opens: number[]): boolean {
  return opens.length >= UNLOCK_OPENS;
}
