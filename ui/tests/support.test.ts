import { describe, expect, it } from "vitest";

import { hasTakenPart } from "../support.js";

describe("hasTakenPart", () => {
  it("is false before this device has asked for or backed anything", () => {
    expect(hasTakenPart({}, "me")).toBe(false);
    expect(hasTakenPart(undefined, "me")).toBe(false);
    expect(hasTakenPart({ a: { other: true, asker: true } }, "me")).toBe(false);
  });

  it("is true once this device has a vote on any tune", () => {
    expect(hasTakenPart({ a: { other: true }, b: { me: true } }, "me")).toBe(true);
  });

  it("tolerates malformed votes", () => {
    expect(hasTakenPart({ a: null, b: "x", c: { me: "yes" } }, "me")).toBe(false);
  });
});
