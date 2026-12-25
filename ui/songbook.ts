import type { DuplicateWhere } from "./dupes.js";

export type CatalogueStatus = "loading" | "ready" | "error";

// Silence must never read as "that song isn't in the book".
export function catalogueEmptyMessage(status: CatalogueStatus, query: string): string {
  if (status === "loading") return "Loading the songbook…";
  if (status === "error") return "Couldn't load the songbook. Check your connection";
  return query.trim() ? `No matches for “${query.trim()}”` : "This songbook has no tunes in it yet";
}

export function tonightTagLabel(where: DuplicateWhere): string {
  return { played: "played", upnext: "up next", requests: "requested" }[where];
}

// Stable, so undated songs keep the order they came in: page order, or the
// search's ranking.
export function newestFirst<T extends { id: string }>(
  entries: T[],
  added: Record<string, string>,
): T[] {
  const time = (entry: T) => Date.parse(added[entry.id] ?? "") || -Infinity;
  return [...entries].sort((a, b) => time(b) - time(a));
}
