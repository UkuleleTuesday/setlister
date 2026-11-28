// A review in progress, kept on this device so a reload or an iOS tab discard
// doesn't cost a rescan (#45). Only the photo-taker's phone has it: the rows
// aren't the night's until review adds them.

import { downscaleImage } from "./downscale.js";
import { isRow } from "./row-shape.js";
import type { Row } from "./types.js";

export const PENDING_REVIEW_KEY = "setlister.review.v1";
// Past a night's length it's a forgotten review, not an interrupted one.
export const PENDING_REVIEW_MAX_AGE_MS = 12 * 60 * 60 * 1000;
// Enough to read handwriting in the lightbox, small enough to leave the
// catalogue cache room in localStorage's ~5 MB.
const PHOTO_MAX_EDGE = 1200;
const PHOTO_QUALITY = 0.7;
const PHOTO_MAX_CHARS = 1_500_000;

export interface PendingReview {
  sessionId: string;
  savedAt: number;
  entries: Row[];
  autoAdded: number;
  autoSkipped: number;
  /** A data: URL, since the scan's blob: URL dies with the page. */
  photo: string | null;
}

export function savePendingReview(review: PendingReview): void {
  try {
    localStorage.setItem(PENDING_REVIEW_KEY, JSON.stringify(review));
  } catch {
    // Likely the quota: the rows matter more than the photo.
    try {
      localStorage.setItem(PENDING_REVIEW_KEY, JSON.stringify({ ...review, photo: null }));
    } catch {
      /* storage blocked (private mode): the review just won't survive a reload */
    }
  }
}

export function clearPendingReview(): void {
  try {
    localStorage.removeItem(PENDING_REVIEW_KEY);
  } catch {
    /* storage blocked: nothing was saved either */
  }
}

const count = (value: unknown): number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;

/** This session's review, if one was left unfinished; anything else reads as none. */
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

/** The photo as a data: URL small enough to store, or null if it can't be. */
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
