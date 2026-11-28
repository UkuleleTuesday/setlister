import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PENDING_REVIEW_KEY,
  PENDING_REVIEW_MAX_AGE_MS,
  type PendingReview,
  clearPendingReview,
  readPendingReview,
  savePendingReview,
} from "../pending-review.js";
import { row } from "./fixtures.js";

const NOW = 1_800_000_000_000;
const PHOTO = "data:image/jpeg;base64,AAAA";

function review(overrides: Partial<PendingReview> = {}): PendingReview {
  return {
    sessionId: "brave-ukulele",
    savedAt: NOW,
    entries: [row({ uid: "a", removed: true })],
    autoAdded: 2,
    autoSkipped: 1,
    photo: PHOTO,
    ...overrides,
  };
}

let store: Map<string, string>;
let quota: number;

beforeEach(() => {
  store = new Map();
  quota = Infinity;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > quota) throw new DOMException("full", "QuotaExceededError");
      store.set(key, value);
    },
    removeItem: (key: string) => void store.delete(key),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("pending review", () => {
  it("reads back what was saved, edits included", () => {
    savePendingReview(review());
    expect(readPendingReview("brave-ukulele", NOW)).toEqual(review());
  });

  it("belongs to its own session only", () => {
    savePendingReview(review());
    expect(readPendingReview("quiet-banjo", NOW)).toBeNull();
  });

  it("drops a review left longer than a night", () => {
    savePendingReview(review());
    expect(readPendingReview("brave-ukulele", NOW + PENDING_REVIEW_MAX_AGE_MS)).not.toBeNull();
    expect(readPendingReview("brave-ukulele", NOW + PENDING_REVIEW_MAX_AGE_MS + 1)).toBeNull();
  });

  it("keeps the rows without the photo when storage is too full for both", () => {
    quota = JSON.stringify(review({ photo: null })).length;
    savePendingReview(review({ photo: `data:image/jpeg;base64,${"A".repeat(10_000)}` }));
    expect(readPendingReview("brave-ukulele", NOW)).toEqual(review({ photo: null }));
  });

  it("survives storage that refuses everything", () => {
    quota = 0;
    expect(() => savePendingReview(review())).not.toThrow();
    expect(readPendingReview("brave-ukulele", NOW)).toBeNull();
  });

  it("is gone once cleared", () => {
    savePendingReview(review());
    clearPendingReview();
    expect(readPendingReview("brave-ukulele", NOW)).toBeNull();
  });

  it("skips bad rows and reads a review with none as nothing", () => {
    store.set(
      PENDING_REVIEW_KEY,
      JSON.stringify({ ...review(), entries: [{ uid: 7 }, row({ uid: "b" })] }),
    );
    expect(readPendingReview("brave-ukulele", NOW)?.entries).toEqual([row({ uid: "b" })]);
    store.set(PENDING_REVIEW_KEY, JSON.stringify({ ...review(), entries: [{ uid: 7 }] }));
    expect(readPendingReview("brave-ukulele", NOW)).toBeNull();
  });

  it("reads bad counts as zero and a non-image photo as none", () => {
    store.set(
      PENDING_REVIEW_KEY,
      JSON.stringify({ ...review(), autoAdded: -1, autoSkipped: "3", photo: "javascript:x" }),
    );
    expect(readPendingReview("brave-ukulele", NOW)).toMatchObject({
      autoAdded: 0,
      autoSkipped: 0,
      photo: null,
    });
  });

  it("reads a corrupt payload as nothing", () => {
    store.set(PENDING_REVIEW_KEY, "{not json");
    expect(readPendingReview("brave-ukulele", NOW)).toBeNull();
  });
});
