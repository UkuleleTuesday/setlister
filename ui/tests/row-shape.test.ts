import { describe, expect, it } from "vitest";
import { alternativesOf, isRow, promotedLabel, sourceLabel } from "../row-shape.js";
import type { Row } from "../types.js";
import { row, song } from "./fixtures.js";

describe("isRow", () => {
  it("wants an object with a string uid", () => {
    expect(isRow(row({ uid: "a" }))).toBe(true);
    expect(isRow({ uid: 7 })).toBe(false);
    expect(isRow([{ uid: "a" }])).toBe(false);
    expect(isRow("a")).toBe(false);
    expect(isRow(null)).toBe(false);
  });
});

describe("alternativesOf", () => {
  const withAlternatives = (alternatives: unknown) =>
    row({ alternatives: alternatives as Row["alternatives"] });

  it("keeps the runner-ups that have an entry to show", () => {
    const good = { entry: song({ title: "Creep", page: 3 }), title_score: 0.8 };
    const bad = [null, "Creep", { title_score: 0.5 }, { entry: "Creep" }];
    expect(alternativesOf(withAlternatives([good, ...bad]))).toEqual([good]);
  });

  it("reads anything but an array as none", () => {
    expect(alternativesOf(withAlternatives("Creep"))).toEqual([]);
    expect(alternativesOf(withAlternatives(undefined))).toEqual([]);
  });
});

describe("sourceLabel", () => {
  it("names each source, so a new one can't read as the whiteboard", () => {
    expect(sourceLabel("manual")).toBe("added manually");
    expect(sourceLabel("room")).toBe("from the room");
    expect(sourceLabel("scan")).toBe("from the whiteboard");
    expect(sourceLabel(undefined)).toBe("from the whiteboard");
  });
});

describe("promotedLabel", () => {
  it("credits whoever moved it up, when that isn't who added it", () => {
    expect(promotedLabel(row({ addedBy: "Sam", promotedBy: "Alex" }))).toBe("moved up by Alex");
    expect(promotedLabel(row({ promotedBy: "Alex" }))).toBe("moved up by Alex");
  });

  it("says nothing for a self-promoted or never-promoted row", () => {
    expect(promotedLabel(row({ addedBy: "Alex", promotedBy: "Alex" }))).toBeNull();
    expect(promotedLabel(row({ addedBy: "Alex" }))).toBeNull();
  });
});
