import { describe, expect, it } from "vitest";

import { UNLOCK_WINDOW_MS, recentOpens, unlocks } from "../dev-tools.js";

function opensAt(...times: number[]): number[] {
  return times.reduce<number[]>((opens, at) => recentOpens(opens, at), []);
}

describe("unlocking developer tools", () => {
  it("unlocks on the third open inside the window", () => {
    expect(unlocks(opensAt(0, 500))).toBe(false);
    expect(unlocks(opensAt(0, 500, 1000))).toBe(true);
  });

  it("forgets opens older than the window", () => {
    expect(unlocks(opensAt(0, 500, UNLOCK_WINDOW_MS))).toBe(false);
    expect(unlocks(opensAt(0, 5000, 5500, 6000))).toBe(true);
  });
});
