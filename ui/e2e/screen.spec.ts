import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.js";
import { startSession } from "./steps.js";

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

test("keeps the screen on only when asked, and only while the session is active", async ({
  phone,
}) => {
  const page = await phone();
  await fakeWakeLock(page);
  await startSession(page);
  expect(await held(page)).toBe(0);

  await page.locator("#settings-toggle").tap();
  const setting = page.getByRole("switch", { name: /Keep the screen on/ });
  await expect(setting).not.toBeChecked();
  await setting.tap();
  await expect.poll(() => held(page)).toBe(1);
  await page.locator("#settings-toggle").tap();

  await page.reload();
  await expect.poll(() => held(page)).toBe(1);

  // The schedule ending, not a tap, is what lets go.
  await page.locator("#window-chip").tap();
  await page.locator("#request-link-schedule > summary").tap();
  const closes = page.locator("#request-link-close-time");
  const aMinuteAgo = await page.evaluate(() => {
    const d = new Date(Date.now() - 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  await closes.fill(aMinuteAgo);
  await closes.dispatchEvent("change");
  await expect.poll(() => held(page)).toBe(0);
});
