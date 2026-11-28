import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class Sentinel extends EventTarget {
  released = false;
  async release() {
    this.released = true;
    this.dispatchEvent(new Event("release"));
  }
}

let held: Sentinel[];
let page: { visibilityState: "visible" | "hidden" };
let store: Map<string, string>;
const request = vi.fn(async () => {
  const sentinel = new Sentinel();
  held.push(sentinel);
  return sentinel;
});

async function load() {
  vi.resetModules();
  return import("../screen-lock.svelte.js");
}

beforeEach(() => {
  held = [];
  page = { visibilityState: "visible" };
  store = new Map();
  vi.stubGlobal("navigator", { wakeLock: { request } });
  vi.stubGlobal("document", page);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  request.mockClear();
});

describe("the screen lock", () => {
  it("holds the screen while it's wanted, and lets go when it isn't", async () => {
    const { holdScreen } = await load();
    await holdScreen(true);
    expect(held).toHaveLength(1);
    await holdScreen(false);
    expect(held[0].released).toBe(true);
  });

  it("asks once, however often it's told", async () => {
    const { holdScreen } = await load();
    await Promise.all([holdScreen(true), holdScreen(true), holdScreen(true)]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("takes it again once the page is back, after the browser dropped it", async () => {
    const { holdScreen, retakeScreen } = await load();
    await holdScreen(true);
    page.visibilityState = "hidden";
    held[0].dispatchEvent(new Event("release"));
    await retakeScreen();
    expect(request).toHaveBeenCalledTimes(1);

    page.visibilityState = "visible";
    await retakeScreen();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("lets go if it was switched off while the request was out", async () => {
    const { holdScreen } = await load();
    const asking = holdScreen(true);
    await holdScreen(false);
    await asking;
    expect(held[0].released).toBe(true);
  });

  it("leaves the screen to sleep when the browser refuses", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    request.mockRejectedValueOnce(new DOMException("battery saver", "NotAllowedError"));
    const { holdScreen } = await load();
    await expect(holdScreen(true)).resolves.toBeUndefined();
  });
});

describe("the setting", () => {
  it("is off until this phone turns it on, and stays as it was left", async () => {
    let { screenLock } = await load();
    expect(screenLock.keepOn).toBe(false);
    screenLock.set(true);
    ({ screenLock } = await load());
    expect(screenLock.keepOn).toBe(true);
    screenLock.set(false);
    ({ screenLock } = await load());
    expect(screenLock.keepOn).toBe(false);
  });

  it("isn't offered where there's no wake lock", async () => {
    const { screenLockSupported } = await load();
    expect(screenLockSupported()).toBe(true);
    vi.stubGlobal("navigator", {});
    expect(screenLockSupported()).toBe(false);
  });
});
