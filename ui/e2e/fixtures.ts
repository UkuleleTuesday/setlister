import { type BrowserContext, type Page, expect, test as base } from "@playwright/test";
import { firebaseConfig } from "../firebase-config.js";
import { type ParseRows, stubApi } from "./api.js";

// The emulator keys data by the app's project id, not test:e2e's --project.
// Its admin routes don't exist in production, so the wipe can only hit the emulator.
const EMULATOR = "http://127.0.0.1:8081";
const PROJECT = firebaseConfig.projectId;

/** The organiser key every test's phones register with. */
export const ORGANISER_KEY = "0123456789abcdef0123456789abcdef";

interface Fixtures {
  /**
   * A new device (own context, localStorage and client id), registered as an
   * organiser unless `room`. `twoLists` keeps Up next and Requests apart (dev tools).
   */
  phone: (options?: { room?: boolean; twoLists?: boolean }) => Promise<Page>;
  parseRows: { current: ParseRows };
  /** Console errors a test expects (a stubbed server error logs one). */
  allowConsole: RegExp[];
}

async function clearFirestore() {
  const res = await fetch(
    `${EMULATOR}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  if (!res.ok) throw new Error(`Couldn't clear the Firestore emulator (${res.status})`);
}

// Proof a push landed. "Bearer owner" is the emulator-only rules bypass.
export async function storedRowCount(sessionId: string): Promise<number> {
  const res = await fetch(
    `${EMULATOR}/v1/projects/${PROJECT}/databases/(default)/documents/sessions/${sessionId}`,
    { headers: { Authorization: "Bearer owner" } },
  );
  if (!res.ok) return 0;
  const doc = (await res.json()) as {
    fields?: { rows?: { mapValue?: { fields?: Record<string, unknown> } } };
  };
  return Object.keys(doc.fields?.rows?.mapValue?.fields ?? {}).length;
}

type Value = { stringValue?: string; booleanValue?: boolean; mapValue?: { fields?: Fields } };
type Fields = Record<string, Value & { arrayValue?: { values?: Value[] } }>;

/** Each stored list's unplayed, unbinned songs by matched title, in order. */
export async function storedLists(
  sessionId: string,
): Promise<{ upNext: string[]; requests: string[] }> {
  const res = await fetch(
    `${EMULATOR}/v1/projects/${PROJECT}/databases/(default)/documents/sessions/${sessionId}`,
    { headers: { Authorization: "Bearer owner" } },
  );
  const fields: Fields = res.ok ? ((await res.json()) as { fields: Fields }).fields : {};
  const rows = fields.rows?.mapValue?.fields ?? {};
  const titles = (order: string) =>
    (fields[order]?.arrayValue?.values ?? [])
      .map((uid) => rows[uid.stringValue ?? ""]?.mapValue?.fields ?? {})
      .filter((row) => !row.played?.booleanValue && !row.binned?.booleanValue)
      .map((row) => row.match?.mapValue?.fields?.title?.stringValue ?? "");
  return { upNext: titles("upNextOrder"), requests: titles("requestsOrder") };
}

const DOCS = `${EMULATOR}/v1/projects/${PROJECT}/databases/(default)/documents`;

/** An unlisted night, so it doesn't stop New session. `extra` fields go in as REST values. */
export async function seedSession(id: string, extra: Record<string, unknown> = {}): Promise<void> {
  const now = { timestampValue: new Date().toISOString() };
  const empty = { arrayValue: {} };
  const res = await fetch(`${DOCS}/sessions?documentId=${id}`, {
    method: "POST",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        v: { integerValue: "1" },
        rows: { mapValue: {} },
        upNextOrder: empty,
        requestsOrder: empty,
        edition: { nullValue: null },
        createdBy: { stringValue: "Alex" },
        listed: { booleanValue: false },
        votes: { mapValue: {} },
        createdAt: now,
        updatedAt: now,
        ...extra,
      },
    }),
  });
  if (!res.ok) throw new Error(`Couldn't seed the session (${res.status})`);
}

export async function setOrganiserKey(key: string): Promise<void> {
  const res = await fetch(`${DOCS}/clubConfig/organiserKey`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { key: { stringValue: key } } }),
  });
  if (!res.ok) throw new Error(`Couldn't set the organiser key (${res.status})`);
}

export async function organiserRows(): Promise<{ name?: string; key?: string }[]> {
  const res = await fetch(`${DOCS}/organisers`, { headers: { Authorization: "Bearer owner" } });
  if (!res.ok) return [];
  const body = (await res.json()) as {
    documents?: { fields: Record<string, { stringValue?: string }> }[];
  };
  return (body.documents ?? []).map(({ fields }) => ({
    name: fields.name?.stringValue,
    key: fields.key?.stringValue,
  }));
}

// Clears the saved name afterwards so specs still get the first-request name prompt.
async function registerOrganiser(page: Page) {
  await page.goto(`/#organise=${ORGANISER_KEY}`);
  await page.locator("#organiser-name").fill("Organiser");
  await page.locator("#organiser-register").tap();
  await page.locator("#organiser-ok").tap();
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("setlister.v1") || "{}");
    localStorage.setItem("setlister.v1", JSON.stringify({ ...saved, name: "" }));
  });
  await page.reload();
}

export const test = base.extend<Fixtures>({
  // Playwright reads dependencies off a destructured first argument, so `{}` is required.
  // eslint-disable-next-line no-empty-pattern
  parseRows: async ({}, use) => {
    await use({ current: [] });
  },

  // eslint-disable-next-line no-empty-pattern
  allowConsole: async ({}, use) => {
    await use([]);
  },

  phone: async ({ browser, parseRows, allowConsole }, use) => {
    // Starting a night is refused while another is planned, so no state may leak.
    await clearFirestore();
    const contexts: BrowserContext[] = [];
    const errors: string[] = [];
    await setOrganiserKey(ORGANISER_KEY);
    await use(async ({ room = false, twoLists = false } = {}) => {
      const label = `phone ${contexts.length + 1}`;
      // browser.newContext() picks up the project's `use` (viewport, touch).
      const context = await browser.newContext();
      contexts.push(context);
      await stubApi(context, () => parseRows.current);
      // The app reaches the emulator only because it's on localhost; anything
      // that escapes to googleapis.com would hit production.
      await context.route(/^https:\/\/[^/]*googleapis\.com\//, (route) => {
        errors.push(`${label}: blocked a real Google API call: ${route.request().url()}`);
        return route.abort();
      });
      context.on("console", (msg) => {
        if (msg.type() !== "error") return;
        if (allowConsole.some((pattern) => pattern.test(msg.text()))) return;
        // "Failed to load resource" names no URL; its location does.
        const where = msg.location().url;
        errors.push(`${label}: ${msg.text()}${where ? ` (${where})` : ""}`);
      });
      context.on("weberror", (err) => errors.push(`${label}: ${err.error().message}`));
      if (twoLists) {
        // Runs in every frame; about:blank has no localStorage, only the app does.
        await context.addInitScript(() => {
          if (location.origin === "null") return;
          const saved = JSON.parse(localStorage.getItem("setlister.devTools.v1") || "{}");
          localStorage.setItem(
            "setlister.devTools.v1",
            JSON.stringify({ ...saved, twoLists: true }),
          );
        });
      }
      const page = await context.newPage();
      if (!room) await registerOrganiser(page);
      return page;
    });
    for (const context of contexts) await context.close();
    expect(errors, "console errors").toEqual([]);
  },
});

export { expect };
