// A session's book changes only when someone picks one, never on a catalogue load.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sync = vi.hoisted(() => ({
  getSessionId: vi.fn(() => "misty-banjo"),
  notifyLocalChange: vi.fn(),
}));
vi.mock("../sync.js", async (original) => ({ ...(await original<object>()), ...sync }));
vi.mock("../firebase.js", () => ({}));
vi.mock("../api.js", () => ({ API_BASE: "" }));

const {
  catalogue,
  chooseEdition,
  loadCatalogue,
  refreshCatalogueIfStale,
  scopeCatalogueToEdition,
} = await import("../catalogue.svelte.js");
const { night } = await import("../night.svelte.js");
const { setOrganiser } = await import("../organiser-status.svelte.js");

const edition = (id: string) => ({ id, title: id, description: "" });

/** Catalogue fetches, answered by hand in any order. */
let pending: { id: string; answer: (ok: boolean) => void }[] = [];

function answer(id: string, ok = true) {
  const i = pending.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(`no ${id} fetch in flight`);
  pending.splice(i, 1)[0].answer(ok);
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

/** What this phone last pushed for the session's book. */
const pushedEdition = () => sync.notifyLocalChange.mock.lastCall?.[0].edition?.id;

/** A snapshot naming `id` as the session's book, as applyRemoteState takes it. */
function remoteBook(id: string) {
  night.edition = edition(id);
  scopeCatalogueToEdition(id);
}

beforeEach(async () => {
  setOrganiser(true);
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const id = new URL(url, "http://x").searchParams.get("edition") ?? "";
      return new Promise((resolve) => {
        pending.push({
          id,
          answer: (ok) =>
            resolve({
              ok,
              json: async () => ({
                edition: edition(id),
                catalogue_generated_at: "",
                catalogue: [{ id: `${id}-song`, display: id, title: id, page: 1 }],
              }),
            }),
        });
      });
    }),
  );
  // The night is on "current", fully loaded.
  night.edition = edition("current");
  catalogue.editionId = "current";
  loadCatalogue("current");
  answer("current");
  await settle();
  sync.notifyLocalChange.mockClear();
});

afterEach(() => {
  pending = [];
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("loading a catalogue never writes the night's book or pushes", async () => {
  night.edition = { id: "current", title: "Picked", description: "" };
  loadCatalogue("current");
  answer("current");
  await settle();

  expect(night.edition.title).toBe("Picked");
  expect(sync.notifyLocalChange).not.toHaveBeenCalled();
});

describe("a book fetch the session has moved off", () => {
  it("is dropped when it lands", async () => {
    remoteBook("xmas");
    remoteBook("current");
    answer("xmas");
    answer("current");
    await settle();

    expect(night.edition?.id).toBe("current");
    expect(catalogue.entries[0].id).toBe("current-song");
    expect(sync.notifyLocalChange).not.toHaveBeenCalled();
  });

  it("isn't retried by the staleness check after it failed", async () => {
    remoteBook("xmas");
    answer("xmas", false);
    await settle();
    remoteBook("current");
    refreshCatalogueIfStale();

    expect(pending.map((p) => p.id)).not.toContain("xmas");
  });
});

describe("chooseEdition", () => {
  it("pushes the new book at once, before its catalogue loads", async () => {
    chooseEdition("xmas");

    expect(night.edition?.id).toBe("xmas");
    expect(pushedEdition()).toBe("xmas");
    expect(catalogue.status).toBe("loading");
  });
});
