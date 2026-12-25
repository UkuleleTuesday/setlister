// Metadata goes by sync's own writes, never the debounced row push.

import { checkAccessAfterRefusal } from "./organiser.svelte.js";
import { readSync, session } from "./session.svelte.js";
import { buildSessionUrl, offerLink } from "./share-link.js";
import * as sync from "./sync.js";
import type { RequestsSwitch } from "./types.js";

export async function shareSessionLink(): Promise<boolean> {
  const id = sync.getSessionId();
  if (!id) return false;
  const label = session.label;
  return offerLink(
    buildSessionUrl(location.href, id),
    label ? `Requests for ${label} · Ukulele Tuesday` : "Ukulele Tuesday requests",
  );
}

export async function changeVisibility(listed: boolean) {
  await metadataWrite(() => sync.setSessionListed(listed));
}

export async function changeBlurb(text: string) {
  await metadataWrite(() => sync.setSessionBlurb(text));
}

export async function changeRequestsMode(mode: RequestsSwitch) {
  await metadataWrite(() => sync.setRequestsMode(mode));
}

// The panel sends both times, so one save can't clear the other.
export async function changeRequestsWindow(times: { opensAt: Date | null; closesAt: Date | null }) {
  await metadataWrite(() => sync.setRequestsWindow(times));
}

// Each control says it failed, under itself (DESIGN.md › Feedback).
async function metadataWrite(write: () => Promise<void>) {
  try {
    await write();
  } catch (err) {
    if (sync.isPermissionDenied(err)) await checkAccessAfterRefusal();
    throw err;
  }
  // Sync applied the write locally; don't wait a round trip for the snapshot.
  readSync();
}
