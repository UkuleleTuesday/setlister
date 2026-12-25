// Room phones never load Auth.

import { getAuth, getFirestore } from "./firebase.js";
import { night } from "./night.svelte.js";
import {
  type RegistrationError,
  describeRegistrationError,
  parseOrganiseInput,
  parseOrganiseKey,
  stripHash,
  withTimeout,
} from "./organiser-link.js";
import { notices } from "./notices.svelte.js";
import { organiserStatus, setOrganiser } from "./organiser-status.svelte.js";
import { overlays } from "./overlays.svelte.js";
import { setPlayerName } from "./player.js";
import * as sync from "./sync.js";
import { storageKey } from "./test-data.js";

export type OrganiserStep = "name" | "working" | "done" | "stale" | "error";

class Organiser {
  sheet = $state<OrganiserStep | null>(null);
  failure = $state<RegistrationError | null>(null);
}

export const organiser = new Organiser();

// The link's key until it registers or is cancelled, so a reload resumes.
const PENDING_KEY = storageKey("setlister.organiseKey.v1");

const REGISTER_TIMEOUT_MS = 15_000;

let linkKey: string | null = null;
let registeredThisLoad = false;

/** Boot, first: strip the key from the URL, or resume a pending one. */
export function takeOrganiseLink(): void {
  const fromLink = takeKeyFromHash();
  linkKey = fromLink ?? readPending();
}

function takeKeyFromHash(): string | null {
  const key = parseOrganiseKey(location.hash);
  if (location.hash) history.replaceState(history.state, "", stripHash(location.href));
  if (key) writePending(key);
  return key;
}

/** Asks for a name only if the phone has none. */
export function startRegistration(): void {
  if (!linkKey) return;
  organiser.failure = null;
  if (night.name.trim()) register();
  else organiser.sheet = "name";
}

/** A tap while the app is open in this tab only changes the hash. */
export function followOrganiseLinks(): void {
  window.addEventListener("hashchange", () => {
    const key = takeKeyFromHash();
    if (!key) return;
    linkKey = key;
    startRegistration();
  });
}

/** Settings → Organisers. False if it isn't a link. */
export function registerFromPaste(text: string): boolean {
  const key = parseOrganiseInput(text);
  if (!key) return false;
  overlays.settings = false;
  registerWithKey(key);
  return true;
}

/** As if the link holding `key` was tapped. */
export function registerWithKey(key: string): void {
  linkKey = key;
  writePending(key);
  startRegistration();
}

export function registerAs(name: string): void {
  setPlayerName(name.trim().slice(0, 60));
  register();
}

/** Cancel passes `forget`; a tap outside keeps the key for a reload. */
export function closeOrganiserSheet({ forget = false } = {}): void {
  if (forget || organiser.sheet === "done" || organiser.sheet === "stale") {
    linkKey = null;
    writePending(null);
  }
  organiser.sheet = null;
}

export function reloadToRegister(): void {
  location.reload();
}

/**
 * After a write the rules refused: true if that was lost access, and this
 * phone is now a room phone. Every refusal reads as permission-denied, so a
 * rules gap (a field shipped before its rules entry) would otherwise pass
 * for a changed key and demote everyone who tried.
 */
export async function checkAccessAfterRefusal(): Promise<boolean> {
  if (!organiserStatus.isOrganiser || !(await accessRevoked())) return false;
  loseOrganiserAccess();
  return true;
}

// The rules never reveal the current key, so the only test is re-registering
// with this phone's own: it passes only while that key is current.
async function accessRevoked(): Promise<boolean> {
  const [{ auth }, { db, fx }] = await Promise.all([getAuth(), getFirestore()]);
  if (!auth.currentUser) return true;
  const row = await fx.getDoc(fx.doc(db, "organisers", auth.currentUser.uid));
  if (!row.exists()) return true;
  try {
    await writeRow(row.data().key, row.data().name);
    return false;
  } catch (err) {
    if (sync.isPermissionDenied(err)) return true;
    throw err;
  }
}

function loseOrganiserAccess(): void {
  setOrganiser(false);
  const message = "Organiser access has changed. Tap the latest organiser link.";
  notices.session.show(message);
  notices.home.show(message);
  sync.refresh().catch(() => {});
}

export async function register(): Promise<void> {
  const key = linkKey;
  const name = night.name.trim().slice(0, 60);
  if (!key || !name) return;
  organiser.sheet = "working";
  organiser.failure = null;
  try {
    await withTimeout(writeRow(key, name), REGISTER_TIMEOUT_MS);
    writePending(null);
    linkKey = null;
    registeredThisLoad = true;
    setOrganiser(true, name);
    organiser.sheet = "done";
  } catch (err) {
    console.warn("Organiser registration failed:", err);
    // Wrong, retired or missing key.
    if ((err as { code?: string }).code === "permission-denied") {
      organiser.sheet = "stale";
    } else {
      organiser.failure = describeRegistrationError(err);
      organiser.sheet = "error";
    }
  }
}

async function writeRow(key: string, name: string): Promise<void> {
  const [{ auth, signInAnonymously }, { db, fx }] = await Promise.all([getAuth(), getFirestore()]);
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  await fx.setDoc(fx.doc(db, "organisers", user.uid), {
    name,
    createdAt: fx.serverTimestamp(),
    key,
  });
}

/** Boot: read back this phone's row, if it registered before. */
export async function restoreOrganiser(): Promise<void> {
  if (!organiserStatus.isOrganiser) return;
  try {
    const [{ auth }, { db, fx }] = await Promise.all([getAuth(), getFirestore()]);
    if (!auth.currentUser) {
      // Sign-in lost, e.g. Safari wiped the site's storage.
      setOrganiser(false);
      return;
    }
    const row = await fx.getDoc(fx.doc(db, "organisers", auth.currentUser.uid));
    if (registeredThisLoad) return;
    setOrganiser(row.exists(), String(row.data()?.name ?? ""));
  } catch {
    /* best-effort */
  }
}

function readPending(): string | null {
  try {
    return sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

function writePending(key: string | null): void {
  try {
    if (key) sessionStorage.setItem(PENDING_KEY, key);
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* storage blocked */
  }
}
