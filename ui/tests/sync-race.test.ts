// #153 through the real sync module: a snapshot landing while an edit waits
// for its debounced push, against a stub Firestore.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListState, Row } from "../types.js";
import { row as baseRow } from "./fixtures.js";

const firebase = vi.hoisted(() => ({ getFirestore: vi.fn() }));
vi.mock("../firebase.js", () => firebase);

const sync = await import("../sync.js");

const row = (uid: string, title: string, fields: Partial<Row> = {}) =>
  baseRow({ uid, raw_title: title, ...fields });

function doc(rows: Row[], requestsOrder: string[], upNextOrder: string[] = []) {
  return {
    v: 1,
    rows: Object.fromEntries(rows.map((r) => [r.uid, r])),
    upNextOrder,
    requestsOrder,
    edition: null,
    votes: {},
  };
}

let onRemote: (data: unknown) => void;
let shown: ListState;
const updateDoc = vi.fn<(ref: unknown, updates: Record<string, unknown>) => Promise<void>>(
  async () => {},
);

async function join(initial: ReturnType<typeof doc>) {
  firebase.getFirestore.mockResolvedValue({
    db: {},
    fx: {
      doc: () => ({}),
      getDoc: async () => ({ exists: () => true, data: () => initial }),
      onSnapshot: (_ref: unknown, next: (snap: unknown) => void) => {
        onRemote = (data) =>
          next({ metadata: { hasPendingWrites: false }, exists: () => true, data: () => data });
        return () => {};
      },
      updateDoc,
      deleteField: () => "DELETE",
      serverTimestamp: () => "NOW",
    },
  });
  // As live.ts does: what's applied is persisted, which re-queues the push.
  await sync.joinSession("misty-banjo", (state) => {
    shown = state;
    sync.notifyLocalChange(state);
  });
}

const titles = (rows: Row[]) => rows.map((r) => r.raw_title);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  sync.leaveSession();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("a snapshot landing before a local edit is pushed", () => {
  const jolene = row("a", "Jolene");
  const hallelujah = row("b", "Hallelujah");
  const letItBe = row("c", "Let It Be");

  it("keeps the edit on screen, shows the peer's change, and still pushes the edit", async () => {
    await join(doc([jolene, hallelujah], ["a", "b"]));
    await vi.runAllTimersAsync();
    updateDoc.mockClear();

    sync.notifyLocalChange({
      upNext: [jolene],
      requests: [{ ...hallelujah, binned: true }],
    });
    onRemote(doc([jolene, hallelujah, letItBe], ["a", "b", "c"]));

    expect(titles(shown.upNext)).toEqual(["Jolene"]);
    expect(titles(shown.requests)).toEqual(["Hallelujah", "Let It Be"]);
    expect(shown.requests[0].binned).toBe(true);

    await vi.runAllTimersAsync();
    expect(updateDoc).toHaveBeenCalledTimes(1);
    const updates = updateDoc.mock.calls[0][1];
    expect(updates["rows.b"]).toMatchObject({ binned: true });
    expect(updates.upNextOrder).toEqual(["a"]);
    expect(updates).not.toHaveProperty("rows.c");
  });

  it("does the same for a snapshot held through a swipe", async () => {
    await join(doc([jolene, hallelujah], ["a", "b"]));
    await vi.runAllTimersAsync();
    updateDoc.mockClear();

    sync.setGestureActive(true);
    onRemote(doc([jolene, hallelujah, letItBe], ["a", "b", "c"]));
    sync.notifyLocalChange({ upNext: [], requests: [jolene, { ...hallelujah, binned: true }] });
    sync.setGestureActive(false);

    expect(shown.requests.find((r) => r.uid === "b")?.binned).toBe(true);
    expect(titles(shown.requests)).toContain("Let It Be");
    await vi.runAllTimersAsync();
    expect(updateDoc.mock.calls[0][1]["rows.b"]).toMatchObject({ binned: true });
  });

  it("applies a snapshot as is when nothing is waiting", async () => {
    await join(doc([jolene], ["a"]));
    await vi.runAllTimersAsync();
    updateDoc.mockClear();

    onRemote(doc([jolene, letItBe], ["a", "c"]));
    expect(titles(shown.requests)).toEqual(["Jolene", "Let It Be"]);
    await vi.runAllTimersAsync();
    expect(updateDoc).not.toHaveBeenCalled();
  });
});
