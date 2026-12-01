// App.svelte mounts each overlay only while it's set here.

import type { CatalogueEntry } from "./types.js";
import type { WhatsNewEntry } from "./whats-new.js";

class Overlays {
  share = $state(false);
  requestLink = $state(false);
  sessionDetails = $state(false);
  /** "name" opens it with the name field focused. */
  settings = $state<boolean | "name">(false);
  newSession = $state(false);
  songbook = $state(false);
  /** The confirm sheet; entry null means a rename. */
  request = $state<{ entry: CatalogueEntry | null } | null>(null);
  whatsNew = $state.raw<WhatsNewEntry[] | null>(null);
  photo = $state<string | null>(null);
  /** The uid of the row whose bin awaits a confirm. */
  bin = $state<string | null>(null);
  testData = $state(false);
}

export const overlays = new Overlays();
