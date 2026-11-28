import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.js";
import { addByName, startSession } from "./steps.js";

// A stand-in that counts holds, so the test can see them.
async function fakeWakeLock(page: Page) {
  await page.addInitScript(() => {
    const counts = { held: 0 };
    Object.assign(window, { wakeLockCounts: counts });
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          counts.held++;
          const sentinel = Object.assign(new EventTarget(), {
            release: async () => {
              counts.held--;
              sentinel.dispatchEvent(new Event("release"));
            },
          });
          return sentinel;
        },
      },
    });
  });
}

const held = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { wakeLockCounts: { held: number } }).wakeLockCounts.held,
  );

test("keeps the screen on only when asked, and only while a tune is up next", async ({ phone }) => {
  const page = await phone();
  await fakeWakeLock(page);
  await startSession(page);
  await addByName(page, "Jolene", { name: "Alex" });
  const row = page.locator("#requests-rows > li").filter({ hasText: "Jolene" });
  await row.getByRole("button", { name: "Move to Up next" }).tap();
  await expect(page.locator("#upnext-rows > li")).toHaveCount(1);
  expect(await held(page)).toBe(0);

  await page.locator("#settings-toggle").tap();
  const setting = page.getByRole("switch", { name: /Keep the screen on/ });
  await expect(setting).not.toBeChecked();
  await setting.tap();
  await expect.poll(() => held(page)).toBe(1);

  await page.locator("#settings-toggle").tap();
  await page.locator("#upnext-rows > li").getByRole("button", { name: "Mark played" }).tap();
  await expect.poll(() => held(page)).toBe(0);

  await page.reload();
  await page.locator("#settings-toggle").tap();
  await expect(page.getByRole("switch", { name: /Keep the screen on/ })).toBeChecked();
});
