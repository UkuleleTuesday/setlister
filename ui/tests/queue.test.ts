import { describe, expect, it } from "vitest";
import { arrange, queueRows, steppedOrder, togglePlayedInQueue } from "../queue.js";
import { playedOrder } from "../recap.js";
import { row } from "./fixtures.js";

const uids = (rows: { uid: string }[]) => rows.map((r) => r.uid);

describe("queueRows", () => {
  it("is Up next then the unarranged requests, hiding what's played or binned", () => {
    const upNext = [row({ uid: "p", played: true }), row({ uid: "a" }), row({ uid: "b" })];
    const requests = [row({ uid: "x" }), row({ uid: "old", binned: true }), row({ uid: "y" })];
    expect(uids(queueRows(upNext, requests))).toEqual(["a", "b", "x", "y"]);
  });
});

describe("arrange", () => {
  it("moves dragged requests into Up next, in the dropped order", () => {
    const upNext = [row({ uid: "a" }), row({ uid: "b" })];
    const requests = [row({ uid: "x" }), row({ uid: "y" })];
    arrange(upNext, requests, ["a", "y", "b", "x"]);
    expect(uids(upNext)).toEqual(["a", "y", "b", "x"]);
    expect(requests).toEqual([]);
  });

  it("keeps played rows at the front of Up next", () => {
    const upNext = [row({ uid: "a" }), row({ uid: "p", played: true }), row({ uid: "b" })];
    const requests = [row({ uid: "x" })];
    arrange(upNext, requests, ["x", "b", "a"]);
    expect(uids(upNext)).toEqual(["p", "x", "b", "a"]);
  });

  it("leaves a request that arrived mid-drag at the end", () => {
    const upNext = [row({ uid: "a" })];
    const requests = [row({ uid: "x" }), row({ uid: "late" })];
    arrange(upNext, requests, ["x", "a"]);
    expect(uids(upNext)).toEqual(["x", "a"]);
    expect(uids(requests)).toEqual(["late"]);
  });
});

describe("steppedOrder", () => {
  it("steps across the line between Up next and the requests", () => {
    const upNext = [row({ uid: "a" }), row({ uid: "p", played: true })];
    const requests = [row({ uid: "x" })];
    expect(steppedOrder(upNext, requests, "x", -1)).toEqual(["x", "a"]);
    expect(steppedOrder(upNext, requests, "a", 1)).toEqual(["x", "a"]);
  });

  it("is null at either end", () => {
    const upNext = [row({ uid: "a" })];
    const requests = [row({ uid: "x" })];
    expect(steppedOrder(upNext, requests, "a", -1)).toBeNull();
    expect(steppedOrder(upNext, requests, "x", 1)).toBeNull();
  });
});

describe("togglePlayedInQueue", () => {
  it("moves a request played off the end into Up next, where Played reads it", () => {
    const upNext = [row({ uid: "a" })];
    const requests = [row({ uid: "x" }), row({ uid: "y" })];
    togglePlayedInQueue(upNext, requests, "x", Date.UTC(2026, 10, 30, 20));
    expect(uids(upNext)).toEqual(["a", "x"]);
    expect(uids(requests)).toEqual(["y"]);
    expect(uids(playedOrder(upNext))).toEqual(["x"]);
    expect(upNext[1].playedAt).toBe("2026-11-30T20:00:00.000Z");
  });

  it("un-plays a row in place", () => {
    const upNext = [row({ uid: "a", played: true, playedAt: "2026-11-30T20:00:00.000Z" })];
    togglePlayedInQueue(upNext, [], "a");
    expect(upNext[0].played).toBe(false);
    expect(upNext[0].playedAt).toBeUndefined();
  });
});
