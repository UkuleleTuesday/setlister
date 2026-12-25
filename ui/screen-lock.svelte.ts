// Keeps the screen on during a night, if this phone asks to (#49): it would
// sleep mid-song, and whoever runs the night unlocks it between tunes, often
// with both hands on a ukulele. Opt-in, as it costs battery.

const KEY = "setlister.keepScreenOn.v1";

/** Safari before 16.4 has no wake lock: there, the setting isn't offered. */
export const screenLockSupported = () => "wakeLock" in navigator;

function readKeepOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

class ScreenLockSetting {
  keepOn = $state(readKeepOn());

  set(on: boolean) {
    this.keepOn = on;
    try {
      if (on) localStorage.setItem(KEY, "1");
      else localStorage.removeItem(KEY);
    } catch {
      /* storage blocked: the setting lasts until reload */
    }
  }
}

export const screenLock = new ScreenLockSetting();

let wanted = false;
let lock: WakeLockSentinel | null = null;
let requesting = false;

/** Whether the screen should stay on now; the lock follows it. */
export function holdScreen(want: boolean): Promise<void> {
  wanted = want;
  return follow();
}

/** On visibilitychange: the browser drops the lock whenever the page is hidden. */
export function retakeScreen(): Promise<void> {
  return follow();
}

async function follow(): Promise<void> {
  if (!wanted) {
    const held = lock;
    lock = null;
    await held?.release();
    return;
  }
  if (lock || requesting || document.visibilityState !== "visible") return;
  requesting = true;
  try {
    const taken = await navigator.wakeLock.request("screen");
    taken.addEventListener("release", () => {
      if (lock === taken) lock = null;
    });
    lock = taken;
  } catch (err) {
    // Refused, e.g. by battery saver: the screen just sleeps as it would anyway.
    console.warn("Couldn't keep the screen on:", err);
  } finally {
    requesting = false;
  }
  // Switched off while the request was out.
  if (!wanted) await follow();
}
