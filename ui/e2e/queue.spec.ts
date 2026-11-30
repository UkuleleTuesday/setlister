import type { Locator, Page } from "@playwright/test";
import { expect, storedLists, test } from "./fixtures.js";
import { addByName, setRequests, startSession } from "./steps.js";

// One queue (#277) is the default (features.singleQueue).

const queueRow = (page: Page, title: string) =>
  page.locator("#upnext-rows > li").filter({ hasText: title });
const queueTitles = (page: Page) => page.locator("#upnext-rows .match-title").allTextContents();

async function dragAbove(page: Page, row: Locator, target: Locator) {
  const from = (await row.locator(".drag-handle").boundingBox())!;
  const top = (await target.boundingBox())!;
  const x = from.x + from.width / 2;
  const y0 = from.y + from.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x, y0 + ((top.y + 4 - y0) * i) / 10);
  await page.mouse.up();
}

async function swipeLeft(page: Page, card: Locator) {
  const box = (await card.boundingBox())!;
  const y = box.y + box.height / 2;
  const from = box.x + box.width / 2;
  await page.mouse.move(from, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from - (box.width * 0.45 * i) / 8, y);
  await page.mouse.up();
}

test("one queue: adds join the end, drag and keys reorder across it, kept on reload", async ({
  phone,
}) => {
  const page = await phone();
  const id = await startSession(page);
  await expect(page.locator("#upnext-empty")).toHaveText(
    "Nothing queued yet. Add a tune or snap the board.",
  );

  await addByName(page, "Jolene", { name: "Alex" });
  await addByName(page, "Hallelujah");
  await addByName(page, "Let It Be");
  await expect(page.locator("#add-feedback")).toHaveText(
    "Added “Let It Be” to the end of Up next.",
  );
  expect(await queueTitles(page)).toEqual(["Jolene", "Hallelujah", "Let It Be"]);
  await expect(page.locator("#requests-rows")).toHaveCount(0);
  await expect(page.locator("#requests h2")).toHaveCount(0);
  await expect(page.locator("#upnext-count")).toHaveText("· 3");
  await expect(queueRow(page, "Jolene").locator(".next-tag")).toHaveText("Next");
  await expect(queueRow(page, "Jolene").getByRole("button", { name: /Move to/ })).toHaveCount(0);

  await dragAbove(page, queueRow(page, "Let It Be"), queueRow(page, "Jolene"));
  await expect.poll(() => queueTitles(page)).toEqual(["Let It Be", "Jolene", "Hallelujah"]);
  await expect
    .poll(() => storedLists(id))
    .toEqual({ upNext: ["Let It Be", "Jolene", "Hallelujah"], requests: [] });

  await addByName(page, "9 to 5");
  await expect
    .poll(() => queueTitles(page))
    .toEqual(["Let It Be", "Jolene", "Hallelujah", "9 to 5"]);
  await queueRow(page, "9 to 5").locator(".drag-handle").focus();
  await page.keyboard.press("ArrowUp");
  await expect
    .poll(() => queueTitles(page))
    .toEqual(["Let It Be", "Jolene", "9 to 5", "Hallelujah"]);
  await expect(queueRow(page, "9 to 5").locator(".drag-handle")).toBeFocused();

  await expect
    .poll(() => storedLists(id))
    .toEqual({ upNext: ["Let It Be", "Jolene", "9 to 5", "Hallelujah"], requests: [] });
  await page.reload();
  await expect
    .poll(() => queueTitles(page))
    .toEqual(["Let It Be", "Jolene", "9 to 5", "Hallelujah"]);
});

test("one queue: a tune plays straight off the end, and binning asks first", async ({ phone }) => {
  const page = await phone();
  await startSession(page);
  await addByName(page, "Jolene", { name: "Alex" });
  await addByName(page, "Hallelujah");

  await queueRow(page, "Hallelujah").getByRole("button", { name: "Mark played" }).tap();
  await expect(page.locator("#played-group")).toContainText("1 played");
  expect(await queueTitles(page)).toEqual(["Jolene"]);

  await swipeLeft(page, queueRow(page, "Jolene"));
  await expect(page.locator("#bin-sheet")).toBeVisible();
  await page.locator("#bin-confirm").tap();
  await expect(page.locator("#upnext-rows > li")).toHaveCount(0);
});

test("one queue: the room's request joins the end, with thumbs up, for both", async ({ phone }) => {
  const organiser = await phone();
  const id = await startSession(organiser);
  await setRequests(organiser, true);
  await addByName(organiser, "Jolene", { name: "Alex" });
  await addByName(organiser, "Hallelujah");
  await dragAbove(organiser, queueRow(organiser, "Hallelujah"), queueRow(organiser, "Jolene"));
  await expect.poll(() => storedLists(id)).toMatchObject({ upNext: ["Hallelujah", "Jolene"] });

  const room = await phone({ room: true });
  await room.goto(`/?session=${id}`);
  await expect.poll(() => queueTitles(room)).toEqual(["Hallelujah", "Jolene"]);
  await addByName(room, "Let It Be", { name: "Sam" });
  await expect.poll(() => queueTitles(room)).toEqual(["Hallelujah", "Jolene", "Let It Be"]);
  await expect(room.locator("#upnext-hint")).toHaveText(
    "Coming up, in order. Thumbs up the ones you want to hear.",
  );
  await queueRow(room, "Jolene")
    .getByRole("button", { name: "I want this one too, 1 person wants it" })
    .tap();

  await expect.poll(() => queueTitles(organiser)).toEqual(["Hallelujah", "Jolene", "Let It Be"]);
  await expect(queueRow(organiser, "Let It Be")).toContainText("Requested by Sam");
  await expect(
    queueRow(organiser, "Jolene").getByRole("button", { name: "You and 1 other want this one" }),
  ).toBeVisible();
});

test("Two lists in developer tools splits the queue on this device", async ({ phone }) => {
  const page = await phone();
  const id = await startSession(page);
  await addByName(page, "Jolene", { name: "Alex" });
  await expect(queueRow(page, "Jolene")).toBeVisible();

  // Three opens of Settings unlock developer tools (dev-tools.ts).
  const gear = page.locator("#settings-toggle");
  for (let open = 1; open <= 3; open++) {
    await gear.tap();
    await expect(page.locator("#settings-panel")).toBeVisible();
    if (open < 3) await gear.tap();
  }
  await page.getByRole("switch", { name: /Two lists/ }).tap();
  await gear.tap();

  await expect(page.locator("#requests-rows > li").filter({ hasText: "Jolene" })).toBeVisible();
  await expect(page.locator("#upnext-rows > li")).toHaveCount(0);
  await expect.poll(() => storedLists(id)).toMatchObject({ upNext: [], requests: ["Jolene"] });
});
