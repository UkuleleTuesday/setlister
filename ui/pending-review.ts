// So a reload or an iOS tab discard mid-review doesn't cost a rescan (#45).

import { downscaleImage } from "./downscale.js";
import { isRow } from "./row-shape.js";
import { storageKey } from "./test-data.js";
import type { Row } from "./types.js";

export const PENDING_REVIEW_KEY = storageKey("setlister.review.v1");
export const PENDING_REVIEW_MAX_AGE_MS = 12 * 60 * 60 * 1000;
// Leaves the catalogue cache room in localStorage's ~5 MB.
const PHOTO_MAX_EDGE = 1200;
const PHOTO_QUALITY = 0.7;
const PHOTO_MAX_CHARS = 1_500_000;

export interface PendingReview {
  sessionId: string;
  savedAt: number;
  entries: Row[];
  autoAdded: number;
  autoSkipped: number;
  /** A data: URL: the scan's blob: URL dies with the page. */
  photo: string | null;
}

export function savePendingReview(review: PendingReview): void {
  try {
    localStorage.setItem(PENDING_REVIEW_KEY, JSON.stringify(review));
  } catch {
    // Likely the quota: keep the rows at least.
    try {
      localStorage.setItem(PENDING_REVIEW_KEY, JSON.stringify({ ...review, photo: null }));
    } catch {
      /* storage blocked: non-fatal */
    }
  }
}

export function clearPendingReview(): void {
  try {
    localStorage.removeItem(PENDING_REVIEW_KEY);
  } catch {
    /* storage blocked: non-fatal */
  }
}

const count = (value: unknown): number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;

export function readPendingReview(sessionId: string, now = Date.now()): PendingReview | null {
  let saved: unknown;
  try {
    saved = JSON.parse(localStorage.getItem(PENDING_REVIEW_KEY) || "null");
  } catch {
    return null;
  }
  if (!saved || typeof saved !== "object") return null;
  const s = saved as Record<string, unknown>;
  if (s.sessionId !== sessionId) return null;
  if (typeof s.savedAt !== "number" || now - s.savedAt > PENDING_REVIEW_MAX_AGE_MS) return null;
  const entries = Array.isArray(s.entries) ? s.entries.filter(isRow) : [];
  if (!entries.length) return null;
  return {
    sessionId,
    savedAt: s.savedAt,
    entries,
    autoAdded: count(s.autoAdded),
    autoSkipped: count(s.autoSkipped),
    photo: typeof s.photo === "string" && s.photo.startsWith("data:image/") ? s.photo : null,
  };
}

export async function storablePhoto(file: File): Promise<string | null> {
  const small = await downscaleImage(file, { maxEdge: PHOTO_MAX_EDGE, quality: PHOTO_QUALITY });
  const url = await new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(small);
  });
  return url && url.length <= PHOTO_MAX_CHARS ? url : null;
}
