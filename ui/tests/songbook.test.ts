import { describe, expect, it } from "vitest";
import { catalogueEmptyMessage, newestFirst, tonightTagLabel } from "../songbook.js";

describe("catalogueEmptyMessage", () => {
  it("says the book is still loading, or failed, before blaming the query", () => {
    expect(catalogueEmptyMessage("loading", "jolene")).toBe("Loading the songbook…");
    expect(catalogueEmptyMessage("error", "jolene")).toBe(
      "Couldn't load the songbook. Check your connection",
    );
  });

  it("names the query on a genuine no-match, trimmed", () => {
    expect(catalogueEmptyMessage("ready", "  zzz ")).toBe("No matches for “zzz”");
  });

  it("calls out an empty book when nothing was searched", () => {
    expect(catalogueEmptyMessage("ready", "  ")).toBe("This songbook has no tunes in it yet");
  });
});

describe("tonightTagLabel", () => {
  it("tags each kind of copy on the night", () => {
    expect(tonightTagLabel("played")).toBe("played");
    expect(tonightTagLabel("upnext")).toBe("up next");
    expect(tonightTagLabel("requests")).toBe("requested");
  });
});

describe("newestFirst", () => {
  const ids = (entries: { id: string }[]) => entries.map((e) => e.id);
  const book = ["a", "b", "c", "d"].map((id) => ({ id }));

  it("puts the latest additions first, the rest in the order given", () => {
    const added = { b: "2026-11-01T00:00:00+00:00", d: "2026-11-29T21:57:01.238908+00:00" };
    expect(ids(newestFirst(book, added))).toEqual(["d", "b", "a", "c"]);
  });

  it("leaves the order alone with no dates, or unreadable ones", () => {
    expect(ids(newestFirst(book, {}))).toEqual(["a", "b", "c", "d"]);
    expect(ids(newestFirst(book, { c: "soon" }))).toEqual(["a", "b", "c", "d"]);
  });
});
