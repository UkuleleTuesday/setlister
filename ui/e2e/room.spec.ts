import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.js";
import { addByName, setRequests, startSession } from "./steps.js";

// Forced open so tests don't depend on the time of day.
async function openForRequests(organiser: Page): Promise<string> {
  const id = await startSession(organiser);
  await setRequests(organiser, true);
  return id;
}

// Waits for the organiser's Jolene, so the room acts on the night as it stands.
async function joinRoom(room: Page, id: string) {
  await room.goto(`/?session=${id}`);
  await expect(room.locator("#room-window")).toHaveText(/requests open/i);
  await expect(room.locator("#session-title")).toHaveCount(0);
  await expect(
    room.locator("#requests-rows").getByRole("listitem").filter({ hasText: "Jolene" }),
  ).toBeVisible();
}

// The request link's write lands inside the add's push debounce; its snapshot
// used to wipe the unpushed tune (#153).
test("a tune added just before the request link changes stays, and reaches the room", async ({
  phone,
}) => {
  const organiser = await phone({ twoLists: true });
  const id = await startSession(organiser);
  await addByName(organiser, "Jolene", { name: "Alex" });
  await setRequests(organiser, true);
  const jolene = organiser
    .locator("#requests-rows")
    .getByRole("listitem")
    .filter({ hasText: "Jolene" });
  await expect(jolene).toBeVisible();

  const room = await phone({ room: true, twoLists: true });
  await joinRoom(room, id);
});

test("the room requests a tune and backs another, and the organiser sees both live", async ({
  phone,
}) => {
  const organiser = await phone({ twoLists: true });
  const id = await openForRequests(organiser);
  await addByName(organiser, "Jolene", { name: "Alex" });

  const room = await phone({ room: true, twoLists: true });
  await joinRoom(room, id);

  await addByName(room, "Let It Be", { name: "Sam" });
  const roomRequests = room.locator("#requests-rows");
  await expect(roomRequests.getByRole("listitem")).toHaveCount(2);

  await roomRequests
    .getByRole("listitem")
    .filter({ hasText: "Jolene" })
    .getByRole("button", { name: "I want this one too, 1 person wants it" })
    .tap();
  await expect(
    roomRequests.getByRole("button", { name: "You and 1 other want this one" }),
  ).toBeVisible();

  const requests = organiser.locator("#requests-rows");
  await expect(requests.getByRole("listitem").filter({ hasText: "Let It Be" })).toContainText(
    "Requested by Sam",
  );
  await expect(
    requests
      .getByRole("listitem")
      .filter({ hasText: "Jolene" })
      .getByRole("button", { name: "You and 1 other want this one" }),
  ).toBeVisible();
});

test("a tune already asked for gets a thumbs up instead of a copy", async ({ phone }) => {
  const organiser = await phone({ twoLists: true });
  const id = await openForRequests(organiser);
  await addByName(organiser, "Jolene", { name: "Alex" });

  const room = await phone({ room: true, twoLists: true });
  await joinRoom(room, id);
  await room.locator(".songbook-trigger:visible").tap();
  await room
    .locator("#songbook-sheet")
    .getByRole("button", { name: /^Jolene - Dolly Parton, page 6, requested/ })
    .tap();

  await expect(room.locator("#add-feedback")).toHaveText("Your thumbs up is on “Jolene”.");
  await expect(room.locator("#requests-rows").getByRole("listitem")).toHaveCount(1);
});

test("the room can leave for the session list and come back", async ({ phone }) => {
  const organiser = await phone();
  const id = await startSession(organiser);

  const room = await phone({ room: true });
  await room.goto(`/?session=${id}`);
  await expect(room.locator("body")).toHaveClass(/room-mode/);
  await expect(room.locator("#window-chip")).toBeHidden();
  await expect(room.locator("#share-toggle")).toBeHidden();
  // The gear holds this phone's settings, so the room keeps it.
  await expect(room.locator("#settings-toggle")).toBeVisible();

  await room.locator("#back-home").tap();
  await expect(room).toHaveURL(/\/$/);
  await expect(room.locator("#new-session")).toHaveCount(0);
  await room.locator(`#home [data-id="${id}"]`).tap();
  await expect(room).toHaveURL(new RegExp(`\\?session=${id}$`));
  await expect(room.locator("#room-window")).toBeVisible();
});

test("days before the night, the room hears when requests open, not that they're over", async ({
  phone,
}) => {
  const organiser = await phone();
  await organiser.setViewportSize({ width: 320, height: 640 });
  await organiser.goto("/");
  await expect(organiser.locator("#session-list-status")).toBeHidden();
  await organiser.locator("#new-session").tap();
  const d = new Date();
  // Tomorrow: the longest day the pill names.
  d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  await organiser
    .locator("#new-session-date")
    .fill(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  await organiser.locator("#new-session-start").tap();
  await organiser.waitForURL(/[?&]session=/);
  const id = new URL(organiser.url()).searchParams.get("session")!;
  // A time alone would read as tonight (#241).
  await expect(organiser.locator("#window-chip")).toHaveText(/^Request link opens \S+ at\s/);
  const chip = (await organiser.locator("#window-chip").boundingBox())!;
  expect(chip.x + chip.width).toBeLessThanOrEqual(320 - 16);

  const room = await phone({ room: true });
  await room.goto(`/?session=${id}`);
  const note = room.locator("#requests-closed-note");
  await expect(note).toBeVisible();
  await expect(note).toHaveText(/^Requests open tomorrow at .+\.$/);
  await expect(room.locator("#room-window")).toHaveText(/^Requests open \S+ at\s/);
});

test("the room's Request a tune is pinned to the bottom, and says why when requests shut", async ({
  phone,
}) => {
  const organiser = await phone({ twoLists: true });
  const id = await openForRequests(organiser);
  await addByName(organiser, "Jolene", { name: "Alex" });

  const room = await phone({ room: true, twoLists: true });
  await room.setViewportSize({ width: 320, height: 640 });
  await joinRoom(room, id);
  const bar = room.locator("#manual-add");
  await expect(bar.getByRole("button", { name: "Request a tune" })).toBeVisible();
  await expect(room.locator(".songbook-trigger")).toHaveCount(1);
  await expect(bar.locator("#camera-button")).toHaveCount(0);
  const box = (await bar.boundingBox())!;
  expect(box.y + box.height).toBeCloseTo(640, 0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);

  await setRequests(organiser, false);
  await expect(bar.locator("#requests-closed-note")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Request a tune" })).toHaveCount(0);
  await expect(room.locator("#room-window")).toHaveText("Requests closed");
});

test("the coffee note waits until the room has asked for a tune, and Not now holds", async ({
  phone,
}) => {
  const organiser = await phone({ twoLists: true });
  const id = await openForRequests(organiser);
  await addByName(organiser, "Jolene", { name: "Alex" });
  await expect(organiser.locator("#support-note")).toHaveCount(0);

  const room = await phone({ room: true, twoLists: true });
  await joinRoom(room, id);
  await expect(room.locator("#support-note")).toHaveCount(0);

  await addByName(room, "Let It Be", { name: "Sam" });
  const note = room.locator("#support-note");
  await expect(note).toBeVisible();
  await expect(note.getByRole("link", { name: /^Chip in €3/ })).toHaveAttribute(
    "href",
    "https://buymeacoffee.com/ukuleletuesday",
  );

  // Last on the page, clear of the pinned bar.
  await room.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const noteBox = (await note.boundingBox())!;
  const barBox = (await room.locator("#manual-add").boundingBox())!;
  expect(noteBox.y + noteBox.height).toBeLessThanOrEqual(barBox.y);

  await note.getByRole("button", { name: "Not now" }).tap();
  await expect(note).toHaveCount(0);
  await room.reload();
  await expect(room.locator("#room-window")).toHaveText(/requests open/i);
  await expect(room.locator("#support-note")).toHaveCount(0);
});

test("three quick opens of Settings unlock developer tools, which can always show the support note", async ({
  phone,
}) => {
  const organiser = await phone({ twoLists: true });
  const id = await openForRequests(organiser);
  await addByName(organiser, "Jolene", { name: "Alex" });

  const room = await phone({ room: true, twoLists: true });
  await room.goto("/");
  const gear = room.locator("#settings-toggle");
  for (let open = 1; open <= 2; open++) {
    await gear.tap();
    await expect(room.locator("#settings-panel")).toBeVisible();
    await expect(room.locator("#dev-tools")).toHaveCount(0);
    await gear.tap();
  }
  await gear.tap();
  await room.getByRole("switch", { name: /Always show the support note/ }).tap();
  await gear.tap();

  await joinRoom(room, id);
  await expect(room.locator("#support-note")).toBeVisible();
  await room.reload();
  await expect(room.locator("#support-note")).toBeVisible();
});
