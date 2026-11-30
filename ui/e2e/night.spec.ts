import { expect, storedLists, storedRowCount, test } from "./fixtures.js";
import { addByName, startSession } from "./steps.js";

test("opens on the session history", async ({ phone }) => {
  const page = await phone();
  await page.goto("/");
  await expect(page.locator("#home")).toBeVisible();
  await expect(page.locator("#no-night")).toContainText("No night planned yet");
});

test("runs a night: add, promote, play and bin, surviving a reload", async ({ phone }) => {
  const page = await phone({ twoLists: true });
  const id = await startSession(page);

  await addByName(page, "Jolene", { name: "Alex" });
  await addByName(page, "Hallelujah");
  const requests = page.locator("#requests-rows");
  await expect(requests.getByRole("listitem")).toHaveCount(2);

  const jolene = requests.getByRole("listitem").filter({ hasText: "Jolene" });
  await jolene.getByRole("button", { name: "Move to Up next" }).tap();
  const upNext = page.locator("#upnext-rows");
  await expect(upNext.getByRole("listitem").filter({ hasText: "Jolene" })).toBeVisible();
  await expect(requests.getByRole("listitem")).toHaveCount(1);

  await upNext
    .getByRole("listitem")
    .filter({ hasText: "Jolene" })
    .getByRole("button", { name: "Mark played" })
    .tap();
  await expect(upNext.getByRole("listitem")).toHaveCount(0);
  await expect(page.locator("#played-group")).toContainText("1 played");

  await requests
    .getByRole("listitem")
    .filter({ hasText: "Hallelujah" })
    .getByRole("button", { name: "Bin" })
    .tap();
  const sheet = page.locator("#bin-sheet");
  await expect(sheet).toContainText("Bin “Hallelujah”?");
  await sheet.getByRole("button", { name: "Keep it" }).tap();
  await expect(sheet).toBeHidden();
  await expect(requests.getByRole("listitem").filter({ hasText: "Hallelujah" })).toBeVisible();

  await requests
    .getByRole("listitem")
    .filter({ hasText: "Hallelujah" })
    .getByRole("button", { name: "Bin" })
    .tap();
  await sheet.getByRole("button", { name: "Bin tune" }).tap();
  await expect(requests.getByRole("listitem")).toHaveCount(0);

  await expect.poll(() => storedRowCount(id)).toBe(1);
  await expect.poll(() => storedLists(id)).toEqual({ upNext: [], requests: [] });
  await page.reload();
  await expect(page.locator("#played-group")).toContainText("1 played");
  await expect(requests.getByRole("listitem")).toHaveCount(0);
});
