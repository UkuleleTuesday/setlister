// One queue (#277, features.singleQueue): Up next, then the requests nobody
// has arranged yet, in arrival order. Storage stays the two lists, so the room
// can keep appending to requestsOrder under today's rules and the flag can go
// off without touching data.
//
// Edited in place: the lists are `night`'s $state arrays.

import { setPlayed, workingRequests, workingUpNext } from "./gig-state.js";
import type { Row } from "./types.js";

export function queueRows(upNext: Row[], requests: Row[]): Row[] {
  return [...workingUpNext(upNext), ...workingRequests(requests)];
}

function replace(list: Row[], rows: Row[]) {
  list.splice(0, list.length, ...rows);
}

/**
 * Lays `uids` out as Up next, in that order, taking rows from either list.
 * Rows not in `uids` (played, legacy binned, or arrived mid-drag) stay put:
 * Up next's at the front, as commitOrder always parks them.
 */
export function arrange(upNext: Row[], requests: Row[], uids: string[]) {
  const byUid = new Map([...upNext, ...requests].map((row) => [row.uid, row]));
  const placed = new Set(uids);
  const ordered = uids.map((uid) => byUid.get(uid)).filter((row) => row !== undefined);
  replace(upNext, [...upNext.filter((row) => !placed.has(row.uid)), ...ordered]);
  replace(
    requests,
    requests.filter((row) => !placed.has(row.uid)),
  );
}

/** The queue's uids with `uid` one slot up (-1) or down (1), or null at an end. */
export function steppedOrder(
  upNext: Row[],
  requests: Row[],
  uid: string,
  delta: -1 | 1,
): string[] | null {
  const uids = queueRows(upNext, requests).map((row) => row.uid);
  const from = uids.indexOf(uid);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= uids.length) return null;
  [uids[from], uids[to]] = [uids[to], uids[from]];
  return uids;
}

/**
 * Played rows live in Up next: the Played group, the recap and dupes' "played"
 * all read it there. So a request played straight off the end moves in first.
 */
export function togglePlayedInQueue(upNext: Row[], requests: Row[], uid: string, now = Date.now()) {
  const index = requests.findIndex((row) => row.uid === uid);
  if (index !== -1) upNext.push(...requests.splice(index, 1));
  const row = upNext.find((e) => e.uid === uid);
  if (row) setPlayed(row, !row.played, now);
}
