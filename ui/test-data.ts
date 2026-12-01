// A build on another Firestore database (PR previews) holds test data. README > Test data.

import { firestoreDatabase } from "./firebase-config.js";
import testData from "./test-data.json";

export const isTestData = firestoreDatabase !== "(default)";

// Public on purpose: it only makes organisers on the test database, and
// ui/scripts/seed-preview.mjs sets it there.
export const TEST_ORGANISER_KEY = testData.organiserKey;

/**
 * Previews share production's origin, so its localStorage. Keys whose value only
 * means something on one database (an organiser sign-up, a session's scan) get
 * that database's prefix.
 */
export function storageKey(key: string): string {
  return isTestData ? `${firestoreDatabase}:${key}` : key;
}
