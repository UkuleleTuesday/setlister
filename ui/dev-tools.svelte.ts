// This device's developer tools: kept in localStorage, never in a session.

import { recentOpens, unlocks } from "./dev-tools.js";

const KEY = "setlister.devTools.v1";

interface Saved {
  unlocked: boolean;
  forceSupportNote: boolean;
}

function read(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<Saved>;
    return { unlocked: saved.unlocked === true, forceSupportNote: saved.forceSupportNote === true };
  } catch {
    return { unlocked: false, forceSupportNote: false };
  }
}

class DevTools {
  #saved = read();
  unlocked = $state(this.#saved.unlocked);
  forceSupportNote = $state(this.#saved.forceSupportNote);
  #opens: number[] = [];

  /** Call on each open of Settings. */
  settingsOpened(now = Date.now()) {
    this.#opens = recentOpens(this.#opens, now);
    if (!this.unlocked && unlocks(this.#opens)) {
      this.unlocked = true;
      this.#save();
    }
  }

  setForceSupportNote(on: boolean) {
    this.forceSupportNote = on;
    this.#save();
  }

  /** Hides the tools and switches off everything they changed. */
  lock() {
    this.unlocked = false;
    this.forceSupportNote = false;
    this.#opens = [];
    this.#save();
  }

  #save() {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ unlocked: this.unlocked, forceSupportNote: this.forceSupportNote }),
      );
    } catch {
      /* storage blocked: the tools last until reload */
    }
  }
}

export const devTools = new DevTools();
