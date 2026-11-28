// #48 through the real sync module, against a stub Firestore.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncStatus } from "../sync.js";
import type { ListState, Row } from "../types.js";
import { row as baseRow } from "./fixtures.js";

const firebase = vi.hoisted(() => ({ getFirestore: vi.fn() }));
vi.mock("../firebase.js", () => firebase);

const sync = await import("../sync.js");

const jolene = baseRow({ uid: "a", raw_title: "Jolene" });
const initial = {
  v: 1,
  rows: { a: jolene },
  upNextOrder: [],
  requestsOrder: ["a"],
  edition: null,
  votes: {},
};

let listeners: { next: (data: unknown) => void; fail: (err: unknown) => void }[];
let statuses: SyncStatus["status"][];
let shown: ListState;
const refused = Object.assign(new Error("refused"), { code: "invalid-argument" });
const updateDoc = vi.fn(async () => {});

beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  listeners = [];
  statuses = [];
  firebase.getFirestore.mockResolvedValue({
    db: {},
    fx: {
      doc: () => ({}),
      getDoc: async () => ({ exists: () => true, data: () => initial }),
      onSnapshot: (_ref: unknown, next: (snap: unknown) => void, fail: (err: unknown) => void) => {
        listeners.push({
          next: (data) =>
            next({ metadata: { hasPendingWrites: false }, exists: () => true, data: () => data }),
          fail,
        });
        return () => {};
      },
      updateDoc,
      deleteField: () => "DELETE",
      serverTimestamp: () => "NOW",
    },
  });
  sync.onStatusChange((status) => statuses.push(status.status));
  await sync.joinSession("misty-banjo", (state) => (shown = state));
});

afterEach(() => {
  sync.leaveSession();
  vi.useRealTimers();
  vi.restoreAllMocks();
  updateDoc.mockReset();
});

const latest = () => listeners[listeners.length - 1];
const titles = (rows: Row[]) => rows.map((r) => r.raw_title);

describe("a listener Firestore drops", () => {
  it("says so once, listens again with backoff, and says when it's back", async () => {
    latest().fail(new Error("internal"));
    expect(statuses.at(-1)).toBe("reconnecting");

    await vi.advanceTimersByTimeAsync(1999);
    expect(listeners).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(listeners).toHaveLength(2);

    latest().fail(new Error("internal"));
    await vi.advanceTimersByTimeAsync(4999);
    expect(listeners).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(listeners).toHaveLength(3);
    expect(statuses.filter((s) => s === "reconnecting")).toHaveLength(1);

    latest().next({ ...initial, rows: { a: jolene, b: { ...jolene, uid: "b" } } });
    expect(statuses.at(-1)).toBe("reconnected");
    expect(shown.requests).toHaveLength(2);
  });

  it("stops trying once the phone leaves the session", async () => {
    latest().fail(new Error("internal"));
    sync.leaveSession();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(listeners).toHaveLength(1);
  });
});

describe("a push Firestore refuses", () => {
  it("is reported, and the doc's own snapshot takes the edit back off screen", async () => {
    updateDoc.mockRejectedValueOnce(refused);
    sync.notifyLocalChange({ upNext: [], requests: [{ ...jolene, raw_title: "Jolly" }] });
    await vi.runAllTimersAsync();
    expect(statuses.at(-1)).toBe("writeFailed");

    // What Firestore sends after rolling back the refused write.
    latest().next(initial);
    expect(titles(shown.requests)).toEqual(["Jolene"]);
  });
});
