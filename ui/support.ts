// The pitch from the front of the room, never a toll (#84): it shows only after
// someone has taken part, and asking for a tune never depends on it.

export const SUPPORT_URL = "https://buymeacoffee.com/ukuleletuesday";

// Per night, not forever: a "Not now" shouldn't follow someone to next week,
// nor nag them again tonight.
const DISMISSED_KEY = "setlister.supportDismissed.v1";

/** True once this device has asked for, or thumbed up, any tune tonight. */
export function hasTakenPart(votes: unknown, clientId: string): boolean {
  if (!votes || typeof votes !== "object") return false;
  return Object.values(votes as Record<string, unknown>).some(
    (row) =>
      !!row && typeof row === "object" && (row as Record<string, unknown>)[clientId] === true,
  );
}

export function readSupportDismissed(): string {
  try {
    return localStorage.getItem(DISMISSED_KEY) || "";
  } catch {
    return "";
  }
}

export function writeSupportDismissed(sessionId: string): void {
  try {
    localStorage.setItem(DISMISSED_KEY, sessionId);
  } catch {
    /* storage blocked: the note comes back on reload, which is harmless */
  }
}
