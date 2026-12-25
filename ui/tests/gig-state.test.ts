import { describe, expect, it } from "vitest";
import { setPlayed, stateTime, workingRequests, workingUpNext } from "../gig-state.js";
import type { Row } from "../types.js";

const T1 = Date.UTC(2026, 9, 21, 20, 42, 11);
const T2 = Date.UTC(2026, 9, 21, 21, 5, 0);

const fresh = (): Pick<Row, "uid" | "played" | "playedAt" | "binned"> => ({
  uid: "a",
  played: false,
  binned: false,
});

describe("setPlayed", () => {
  it("records the moment as an ISO string", () => {
    const row = fresh();
    setPlayed(row, true, T1);
    expect(row.played).toBe(true);
    expect(row.playedAt).toBe("2026-10-21T20:42:11.000Z");
  });

  it("un-playing removes the key rather than leaving undefined behind", () => {
    const row = fresh();
    setPlayed(row, true, T1);
    setPlayed(row, false, T2);
    expect(row.played).toBe(false);
    expect("playedAt" in row).toBe(false);
  });

  it("a re-mark records the new moment", () => {
    const row = fresh();
    setPlayed(row, true, T1);
    setPlayed(row, false);
    setPlayed(row, true, T2);
    expect(row.playedAt).toBe(new Date(T2).toISOString());
  });

  it("defaults to now", () => {
    const before = Date.now();
    const row = fresh();
    setPlayed(row, true);
    expect(stateTime(row.playedAt)!.getTime()).toBeGreaterThanOrEqual(before);
  });
});

describe("stateTime", () => {
  it("parses a stored ISO string", () => {
    expect(stateTime("2026-10-21T20:42:11.000Z")!.getTime()).toBe(T1);
  });

  it("is null for absent or garbage values", () => {
    expect(stateTime(undefined)).toBeNull();
    expect(stateTime(null)).toBeNull();
    expect(stateTime("soon")).toBeNull();
    expect(stateTime(T1)).toBeNull();
  });
});

describe("the working lists", () => {
  const rows = [
    { ...fresh(), uid: "open" },
    { ...fresh(), uid: "played", played: true },
    // Nights from before binning deleted rows can hold these.
    { ...fresh(), uid: "binned", binned: true },
  ];

  it("Up next shows neither played nor binned rows", () => {
    expect(workingUpNext(rows).map((r) => r.uid)).toEqual(["open"]);
  });

  it("Requests shows no binned rows", () => {
    expect(workingRequests(rows).map((r) => r.uid)).toEqual(["open", "played"]);
  });
});
