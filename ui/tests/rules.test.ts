// Needs the emulator (`npm run test:emulator`). A bare `npm test` fails these
// on purpose: skipping the security suite must never look like passing.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  type Firestore,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  updateDoc,
  deleteField,
  arrayUnion,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { linkState } from "../request-window.js";
import { isPastNight } from "../session-index.js";

const RULES = fileURLToPath(new URL("../../firestore.rules", import.meta.url));

let testEnv: RulesTestEnvironment;
let db: Firestore;

// Contexts are typed as the compat SDK; the modular functions accept them at runtime.
const modular = (compat: unknown) => compat as Firestore;

type Doc = Record<string, unknown>;

const NOW = Timestamp.fromMillis(1_770_000_000_000); // fixed, well in the past

// Room writes are checked against the server clock, so their nights are set
// relative to it.
const HOUR = 3_600_000;
const hoursFromNow = (h: number) => Timestamp.fromMillis(Date.now() + h * HOUR);

const ORGANISER = "org";
const CURRENT_KEY = "0123456789abcdef0123456789abcdef";

function session(overrides: Doc = {}): Doc {
  return {
    v: 1,
    rows: {},
    upNextOrder: [],
    requestsOrder: [],
    edition: null,
    createdBy: "Alex",
    listed: true,
    requestsOpen: true,
    votes: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function indexEntry(overrides: Doc = {}): Doc {
  return { v: 1, createdBy: "Alex", createdAt: NOW, ...overrides };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-setlister",
    firestore: { rules: readFileSync(RULES, "utf8"), host: "127.0.0.1", port: 8081 },
  });
  db = modular(testEnv.authenticatedContext(ORGANISER).firestore());
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seed(async (adminDb) => {
    await setDoc(doc(adminDb, "clubConfig", "organiserKey"), { key: CURRENT_KEY });
    await setDoc(doc(adminDb, "organisers", ORGANISER), {
      name: "Org",
      createdAt: NOW,
      key: CURRENT_KEY,
    });
  });
});

function seed(fn: (adminDb: Firestore) => Promise<unknown>) {
  return testEnv.withSecurityRulesDisabled(async (ctx) => {
    await fn(modular(ctx.firestore()));
  });
}

describe("sessions/{id}", () => {
  it("accepts a session in the current shape", async () => {
    await assertSucceeds(setDoc(doc(db, "sessions", "misty-banjo"), session()));
  });

  it("rejects the retired name and expiresAt fields", async () => {
    await assertFails(setDoc(doc(db, "sessions", "misty-banjo"), session({ name: "Open mic" })));
    await assertFails(setDoc(doc(db, "sessions", "misty-banjo"), session({ expiresAt: NOW })));
  });

  // Cached bundles from before #219 still send this with every push.
  it("accepts an update deleting expiresAt from a doc that never had it", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessions", "misty-banjo"), session()));
    await assertSucceeds(
      updateDoc(doc(db, "sessions", "misty-banjo"), {
        upNextOrder: [],
        updatedAt: serverTimestamp(),
        expiresAt: deleteField(),
      }),
    );
  });

  it("accepts a legacy doc with no createdBy/listed/requestsOpen/window fields at all", async () => {
    const legacy = session();
    delete legacy.createdBy;
    delete legacy.listed;
    delete legacy.requestsOpen;
    delete legacy.requestsOpensAt;
    delete legacy.requestsClosesAt;
    await assertSucceeds(setDoc(doc(db, "sessions", "misty-banjo"), legacy));
  });

  it("rejects an unknown field", async () => {
    await assertFails(setDoc(doc(db, "sessions", "misty-banjo"), session({ sneaky: true })));
  });

  it("accepts a blurb up to 160 chars, and nothing longer or non-string", async () => {
    await assertSucceeds(
      setDoc(doc(db, "sessions", "misty-banjo"), session({ blurb: "x".repeat(160) })),
    );
    await assertFails(
      setDoc(doc(db, "sessions", "sunny-kazoo"), session({ blurb: "x".repeat(161) })),
    );
    await assertFails(setDoc(doc(db, "sessions", "sunny-kazoo"), session({ blurb: 7 })));
  });

  it("rejects an over-long createdBy", async () => {
    await assertFails(
      setDoc(doc(db, "sessions", "misty-banjo"), session({ createdBy: "x".repeat(61) })),
    );
  });

  it("rejects a non-boolean listed", async () => {
    await assertFails(setDoc(doc(db, "sessions", "misty-banjo"), session({ listed: "yes" })));
  });

  it("accepts requestsOpen either way", async () => {
    for (const requestsOpen of [true, false]) {
      await assertSucceeds(setDoc(doc(db, "sessions", "misty-banjo"), session({ requestsOpen })));
    }
  });

  it("rejects a non-boolean requestsOpen", async () => {
    await assertFails(
      setDoc(doc(db, "sessions", "misty-banjo"), session({ requestsOpen: "closed" })),
    );
  });

  it("accepts requestsOpensAt/requestsClosesAt as timestamps, and a doc with neither", async () => {
    const ref = doc(db, "sessions", "misty-banjo");
    await assertSucceeds(setDoc(ref, session({ requestsOpensAt: NOW, requestsClosesAt: NOW })));
    const noWindow = session();
    delete noWindow.requestsOpensAt;
    delete noWindow.requestsClosesAt;
    await assertSucceeds(setDoc(ref, noWindow));
  });

  it("rejects a non-timestamp requestsOpensAt or requestsClosesAt", async () => {
    await assertFails(
      setDoc(doc(db, "sessions", "misty-banjo"), session({ requestsOpensAt: "soon" })),
    );
    await assertFails(
      setDoc(doc(db, "sessions", "misty-banjo"), session({ requestsClosesAt: "late" })),
    );
  });

  it("accepts a votes map, and a doc with no votes at all", async () => {
    const ref = doc(db, "sessions", "misty-banjo");
    await assertSucceeds(setDoc(ref, session({ votes: { "row-1": { "client-1": true } } })));
    const legacy = session();
    delete legacy.votes;
    await assertSucceeds(setDoc(ref, legacy));
  });

  it("rejects a non-map votes", async () => {
    await assertFails(setDoc(doc(db, "sessions", "misty-banjo"), session({ votes: 3 })));
  });

  // Real UUIDs: hyphens in both path segments are the part worth proving.
  it("merges concurrent votes written as nested field paths", async () => {
    const ref = doc(db, "sessions", "misty-banjo");
    const row = "c028d0b7-0206-48a6-bd90-e9cf7cd8afc6";
    const a = "9f1c2d3e-aaaa-4bbb-8ccc-111111111111";
    const b = "7e2b1a0f-dddd-4eee-9fff-222222222222";
    const base = session();
    delete base.votes;
    await setDoc(ref, base);

    await assertSucceeds(updateDoc(ref, { [`votes.${row}.${a}`]: true }));
    await assertSucceeds(updateDoc(ref, { [`votes.${row}.${b}`]: true }));
    expect((await getDoc(ref)).data()!.votes[row]).toEqual({ [a]: true, [b]: true });

    await assertSucceeds(updateDoc(ref, { [`votes.${row}.${a}`]: deleteField() }));
    expect((await getDoc(ref)).data()!.votes[row]).toEqual({ [b]: true });

    await assertSucceeds(updateDoc(ref, { [`rows.${row}`]: { uid: row } }));
    expect((await getDoc(ref)).data()!.votes[row]).toEqual({ [b]: true });
  });

  // Pinned so a future row-schema rule can't break "mark played" for deployed bundles.
  it("accepts a row carrying gig-state.ts's played/binned times", async () => {
    const ref = doc(db, "sessions", "misty-banjo");
    await setDoc(ref, session());
    await assertSucceeds(
      updateDoc(ref, {
        "rows.r1": { uid: "r1", played: true, playedAt: "2026-10-21T20:42:11.000Z" },
        "rows.r2": { uid: "r2", binned: true, binnedAt: "2026-10-21T20:45:00.000Z" },
      }),
    );
    expect((await getDoc(ref)).data()!.rows.r1.playedAt).toBe("2026-10-21T20:42:11.000Z");
  });

  it("rejects a malformed id", async () => {
    for (const id of ["mistybanjo", "Misty-Banjo", "misty-banjo-2"]) {
      await assertFails(setDoc(doc(db, "sessions", id), session()));
    }
  });

  it("never allows a delete: history is kept forever", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessions", "misty-banjo"), session()));
    await assertFails(deleteDoc(doc(db, "sessions", "misty-banjo")));
  });

  it("is publicly readable", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessions", "misty-banjo"), session()));
    await assertSucceeds(getDoc(doc(db, "sessions", "misty-banjo")));
  });
});

describe("sessions/{id}/presence/{clientId}", () => {
  const beat = () => ({
    name: "Robin",
    updatedAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60_000),
  });
  let room: Firestore;
  beforeEach(() => {
    room = modular(testEnv.unauthenticatedContext().firestore());
  });

  it("lets any phone join, beat, and leave a session's roster", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessions", "misty-banjo"), session()));
    const ref = doc(room, "sessions", "misty-banjo", "presence", "phone-1");
    await assertSucceeds(setDoc(ref, beat()));
    await assertSucceeds(setDoc(ref, beat()));
    await assertSucceeds(getDocs(collection(room, "sessions", "misty-banjo", "presence")));
    await assertSucceeds(deleteDoc(ref));
  });

  it("refuses a roster row under a session that doesn't exist", async () => {
    await assertFails(setDoc(doc(room, "sessions", "no-such", "presence", "phone-1"), beat()));
  });

  it("refuses extra keys, a long name and an expiry past the TTL cap", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessions", "misty-banjo"), session()));
    const ref = doc(room, "sessions", "misty-banjo", "presence", "phone-1");
    await assertFails(setDoc(ref, { ...beat(), admin: true }));
    await assertFails(setDoc(ref, { ...beat(), name: "x".repeat(61) }));
    await assertFails(setDoc(ref, { ...beat(), expiresAt: hoursFromNow(2) }));
  });
});

describe("sessionIndex/{id}", () => {
  it("accepts a well-formed listing row", async () => {
    await assertSucceeds(setDoc(doc(db, "sessionIndex", "misty-banjo"), indexEntry()));
  });

  it("is listable, as the home screen does", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessionIndex", "misty-banjo"), indexEntry()));
    const snap = await assertSucceeds(getDocs(collection(db, "sessionIndex")));
    expect(snap.size).toBe(1);
  });

  it("rejects a malformed id", async () => {
    for (const id of ["mistybanjo", "Misty-Banjo", "misty-banjo-2"]) {
      await assertFails(setDoc(doc(db, "sessionIndex", id), indexEntry()));
    }
  });

  it("rejects an unknown field", async () => {
    await assertFails(setDoc(doc(db, "sessionIndex", "misty-banjo"), indexEntry({ rows: {} })));
  });

  it("rejects a name: the date is the identity", async () => {
    await assertFails(
      setDoc(doc(db, "sessionIndex", "misty-banjo"), indexEntry({ name: "Open mic night" })),
    );
  });

  it("accepts a future createdAt inside the planning window", async () => {
    // Wall-clock offsets: request.time is the emulator's clock. One id per case,
    // since a second write would be an update, where createdAt is immutable.
    for (const [days, id] of [
      [7, "misty-banjo"],
      [59, "sunny-kazoo"],
    ] as const) {
      await assertSucceeds(
        setDoc(
          doc(db, "sessionIndex", id),
          indexEntry({ createdAt: Timestamp.fromMillis(Date.now() + days * 86_400_000) }),
        ),
      );
    }
  });

  it("rejects a createdAt more than 60 days out", async () => {
    await assertFails(
      setDoc(
        doc(db, "sessionIndex", "misty-banjo"),
        indexEntry({ createdAt: Timestamp.fromMillis(Date.now() + 61 * 86_400_000) }),
      ),
    );
  });

  it("allows a same-provenance rewrite (re-listing), but not rewriting provenance", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessionIndex", "misty-banjo"), indexEntry()));
    await assertSucceeds(setDoc(doc(db, "sessionIndex", "misty-banjo"), indexEntry()));
    await assertFails(
      updateDoc(doc(db, "sessionIndex", "misty-banjo"), { createdBy: "Someone else" }),
    );
    await assertFails(
      updateDoc(doc(db, "sessionIndex", "misty-banjo"), { createdAt: Timestamp.fromMillis(0) }),
    );
  });

  it("lets an organiser set and clear a listed night's blurb", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessionIndex", "misty-banjo"), indexEntry()));
    const ref = doc(db, "sessionIndex", "misty-banjo");
    await assertSucceeds(updateDoc(ref, { blurb: "Christmas night: hats on" }));
    await assertFails(updateDoc(ref, { blurb: "x".repeat(161) }));
    await assertSucceeds(updateDoc(ref, { blurb: deleteField() }));
  });

  it("allows a delete, which un-lists the session", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "sessionIndex", "misty-banjo"), indexEntry()));
    await assertSucceeds(deleteDoc(doc(db, "sessionIndex", "misty-banjo")));
  });
});

// "The room": unauthenticated, signed in without a row, or holding a retired key.
describe("session writes: organisers and the room", () => {
  const ID = "misty-banjo";
  const OLD_KEY = "ffffffffffffffffffffffffffffffff";

  const contexts = () => ({
    anonymous: modular(testEnv.unauthenticatedContext().firestore()),
    signedIn: modular(testEnv.authenticatedContext("guest").firestore()),
    retired: modular(testEnv.authenticatedContext("old").firestore()),
  });

  const existing = (uid: string): Doc => ({
    uid,
    source: "scan",
    raw_title: "Jolene",
    removed: false,
    played: false,
    binned: false,
  });

  // models.py CatalogueEntry.
  const CREEP = {
    id: "creep",
    display: "Creep - Radiohead",
    title: "Creep",
    artist: "Radiohead",
    page: 12,
  };

  // Mirrors adds.ts.
  const roomRow = (uid: string, overrides: Doc = {}): Doc => ({
    uid,
    source: "room",
    addedBy: "Sam",
    raw_title: "Creep",
    raw_page: 12,
    notes: null,
    crossed_out: false,
    status: "confirmed",
    method: "none",
    confidence: 1,
    match: CREEP,
    alternatives: [],
    explanation: "Added manually",
    removed: false,
    played: false,
    binned: false,
    ...overrides,
  });

  // sync.ts roomRequestUpdates().
  const addRequest = (client: Firestore, uid: string, row: Doc = roomRow(uid)) =>
    updateDoc(doc(client, "sessions", ID), {
      [`rows.${uid}`]: row,
      requestsOrder: arrayUnion(uid),
      [`votes.${uid}.c1`]: true,
      updatedAt: serverTimestamp(),
    });

  // sync.ts roomVoteUpdates().
  const vote = (client: Firestore, uid: string, on: boolean) =>
    updateDoc(doc(client, "sessions", ID), {
      [`votes.${uid}.c1`]: on ? true : deleteField(),
      updatedAt: serverTimestamp(),
    });

  const write = (client: Firestore, updates: Doc) =>
    updateDoc(doc(client, "sessions", ID), { ...updates, updatedAt: serverTimestamp() });

  beforeEach(() =>
    seed(async (adminDb) => {
      await setDoc(doc(adminDb, "organisers", "old"), { name: "Ex", createdAt: NOW, key: OLD_KEY });
      await setDoc(
        doc(adminDb, "sessions", ID),
        session({
          rows: { r1: existing("r1"), r2: existing("r2") },
          requestsOrder: ["r1", "r2"],
          votes: { r1: { asker: true } },
          createdAt: hoursFromNow(0),
        }),
      );
      await setDoc(doc(adminDb, "sessionIndex", ID), indexEntry());
    }),
  );

  it("lets the room add one request with its vote, and toggle a vote", async () => {
    for (const [name, client] of Object.entries(contexts())) {
      const uid = `new-${name}`;
      await assertSucceeds(addRequest(client, uid));
      await assertSucceeds(vote(client, "r2", true));
      await assertSucceeds(vote(client, "r2", false));
    }
  });

  it("lets the room add to a legacy session with no votes field", async () => {
    const legacy = session({ createdAt: hoursFromNow(0) });
    delete legacy.votes;
    delete legacy.listed;
    await seed((adminDb) => setDoc(doc(adminDb, "sessions", ID), legacy));
    const { anonymous } = contexts();
    await assertSucceeds(addRequest(anonymous, "fresh"));
  });

  it("refuses a room request that isn't one plain new row", async () => {
    const { anonymous } = contexts();
    const bad: Doc[] = [
      roomRow("x", { admin: true }),
      roomRow("x", { source: "manual" }),
      roomRow("x", { played: true }),
      roomRow("x", { binned: true }),
      roomRow("x", { removed: true }),
      roomRow("x", { raw_title: 42 }),
      roomRow("x", { raw_title: "x".repeat(201) }),
      roomRow("x", { addedBy: "x".repeat(61) }),
      roomRow("x", { notes: "x".repeat(121) }),
      roomRow("x", { explanation: "x".repeat(101) }),
      roomRow("x", { alternatives: [{ entry: CREEP, title_score: 1 }] }),
      roomRow("x", { status: "x".repeat(50) }),
      roomRow("x", { method: "bogus" }),
      roomRow("x", { confidence: "high" }),
      roomRow("x", { raw_page: "12" }),
      roomRow("x", { crossed_out: "no" }),
      roomRow("x", { match: "Creep" }),
      roomRow("x", { match: { ...CREEP, lyrics: "x" } }),
      roomRow("x", { match: { ...CREEP, display: "x".repeat(301) } }),
      roomRow("x", { match: { ...CREEP, artist: "x".repeat(201) } }),
      roomRow("not-x"),
    ];
    for (const row of bad) await assertFails(addRequest(anonymous, "x", row));
  });

  it("refuses two room requests in one write", async () => {
    const { anonymous } = contexts();
    await assertFails(
      write(anonymous, {
        "rows.a": roomRow("a"),
        "rows.b": roomRow("b"),
        requestsOrder: arrayUnion("a", "b"),
      }),
    );
  });

  it("refuses a room request missing from requestsOrder", async () => {
    const { anonymous } = contexts();
    await assertFails(write(anonymous, { "rows.a": roomRow("a") }));
  });

  it("caps a night at 300 rows, for organisers too", async () => {
    const uids = Array.from({ length: 300 }, (_, i) => `r${i}`);
    await seed((adminDb) =>
      setDoc(
        doc(adminDb, "sessions", ID),
        session({
          rows: Object.fromEntries(uids.map((uid) => [uid, existing(uid)])),
          requestsOrder: uids,
          createdAt: hoursFromNow(0),
        }),
      ),
    );
    const { anonymous } = contexts();
    await assertFails(addRequest(anonymous, "one-more"));
    await assertFails(addRequest(db, "one-more"));
    await assertSucceeds(write(db, { "rows.r0.played": true }));
  });

  it("caps one tune's voters, however many a write brings", async () => {
    const full = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`v${i}`, true]));
    await seed((adminDb) =>
      updateDoc(doc(adminDb, "sessions", ID), { votes: { r1: full, r2: { asker: true } } }),
    );
    const { anonymous } = contexts();
    await assertFails(vote(anonymous, "r1", true));
    await assertFails(write(anonymous, { "votes.r2": { ...full, asker: true } }));
    await assertSucceeds(vote(anonymous, "r2", true));
  });

  it("counts the right tune when two have the same voters", async () => {
    await seed((adminDb) =>
      updateDoc(doc(adminDb, "sessions", ID), {
        votes: { r1: { asker: true }, r2: { asker: true } },
      }),
    );
    const { anonymous } = contexts();
    await assertSucceeds(vote(anonymous, "r2", true));
    await assertSucceeds(vote(anonymous, "r2", false));
  });

  it("refuses every other room write", async () => {
    const { anonymous, signedIn, retired } = contexts();
    const writes: Doc[] = [
      { "rows.r1.played": true },
      { "rows.r1": deleteField() },
      { votes: {} },
      { "votes.r1.c1": true, "votes.r2.c1": true },
      { "votes.r1": deleteField() },
      { "votes.ghost.c1": true },
      { requestsOrder: ["r2", "r1"] },
      { requestsOrder: [] },
      { upNextOrder: ["r1"] },
      { edition: { id: "x" } },
      { listed: false },
      { blurb: "Free beer" },
      { requestsOpen: false },
      { requestsOpensAt: NOW },
      { requestsClosesAt: NOW },
    ];
    for (const client of [anonymous, signedIn, retired]) {
      for (const updates of writes) await assertFails(write(client, updates));
      await assertFails(
        updateDoc(doc(client, "sessions", ID), { "votes.r2.c1": true, updatedAt: NOW }),
      );
      await assertFails(setDoc(doc(client, "sessions", "other-night"), session()));
      await assertFails(setDoc(doc(client, "sessionIndex", "other-night"), indexEntry()));
      await assertFails(deleteDoc(doc(client, "sessionIndex", ID)));
      await assertFails(updateDoc(doc(client, "sessionIndex", ID), { blurb: "Free beer" }));
    }
  });

  it("lets an organiser do all of it", async () => {
    await assertSucceeds(addRequest(db, "org-row"));
    await assertSucceeds(write(db, { "rows.r1.played": true }));
    await assertSucceeds(write(db, { "rows.r2": deleteField() }));
    await assertSucceeds(write(db, { requestsOrder: ["org-row"], upNextOrder: ["r1"] }));
    await assertSucceeds(write(db, { votes: {}, listed: false, requestsOpen: true }));
    await assertSucceeds(setDoc(doc(db, "sessions", "other-night"), session()));
    await assertSucceeds(setDoc(doc(db, "sessionIndex", "other-night"), indexEntry()));
    await assertSucceeds(deleteDoc(doc(db, "sessionIndex", "other-night")));
  });

  describe("only while the night takes requests", () => {
    type Case = {
      name: string;
      startsIn: number;
      requestsOpen?: boolean;
      opensIn?: number;
      closesIn?: number;
      open: boolean;
    };
    // Starts are now or whole hours away, so the client's local-time bounds
    // can't flip a case with the time of day the suite runs at.
    const cases: Case[] = [
      { name: "inside the default window", startsIn: 1, open: true },
      { name: "more than 2 hours before the start", startsIn: 3, open: false },
      { name: "on a night long over", startsIn: -26, open: false },
      { name: "View only inside the window", startsIn: 1, requestsOpen: false, open: false },
      { name: "forced open days ahead", startsIn: 72, requestsOpen: true, open: true },
      { name: "forced open on a night long over", startsIn: -26, requestsOpen: true, open: false },
      { name: "after a set close", startsIn: 0, closesIn: -1 / 6, open: false },
      { name: "before a set open", startsIn: 0, opensIn: 1, closesIn: 3, open: false },
      { name: "inside a set window", startsIn: 5, opensIn: -1 / 6, closesIn: 3, open: true },
      {
        name: "a set close at or before the open",
        startsIn: 0,
        opensIn: 2,
        closesIn: 1,
        open: true,
      },
      { name: "a set open before the start", startsIn: 5, opensIn: 1, open: false },
      // The client's default close lands before this open, so it fails open.
      { name: "a set open long after the start", startsIn: 0, opensIn: 20, open: true },
    ];

    for (const c of cases) {
      it(`${c.open ? "takes" : "refuses"} the room's writes ${c.name}, as the room view shows`, async () => {
        const createdAt = hoursFromNow(c.startsIn);
        const window: Doc = {};
        if (c.requestsOpen !== undefined) window.requestsOpen = c.requestsOpen;
        if (c.opensIn !== undefined) window.requestsOpensAt = hoursFromNow(c.opensIn);
        if (c.closesIn !== undefined) window.requestsClosesAt = hoursFromNow(c.closesIn);
        const night = session({ rows: { r2: existing("r2") }, requestsOrder: ["r2"], createdAt });
        delete night.requestsOpen;
        Object.assign(night, window);
        await seed((adminDb) => setDoc(doc(adminDb, "sessions", ID), night));

        const now = new Date();
        const meta = {
          requestsOpen: c.requestsOpen ?? null,
          requestsOpensAt: (window.requestsOpensAt as Timestamp | undefined)?.toDate() ?? null,
          requestsClosesAt: (window.requestsClosesAt as Timestamp | undefined)?.toDate() ?? null,
        };
        const roomCanRequest =
          linkState(meta, createdAt.toDate(), now).open && !isPastNight(createdAt.toDate(), now);
        expect(roomCanRequest).toBe(c.open);

        const { anonymous } = contexts();
        const expectRule = (write: Promise<unknown>) =>
          c.open ? assertSucceeds(write) : assertFails(write);
        await expectRule(addRequest(anonymous, "fresh"));
        await expectRule(vote(anonymous, "r2", true));
        await assertSucceeds(addRequest(db, "from-organiser"));
      });
    }

    it("allows a few minutes of phone clock drift either side", async () => {
      const { anonymous } = contexts();
      const nights: Doc[] = [
        session({ createdAt: hoursFromNow(2 + 2 / 60) }),
        session({ createdAt: hoursFromNow(-1), requestsClosesAt: hoursFromNow(-2 / 60) }),
      ];
      for (const night of nights) {
        delete night.requestsOpen;
        await seed((adminDb) => setDoc(doc(adminDb, "sessions", ID), night));
        await assertSucceeds(addRequest(anonymous, `drift-${nights.indexOf(night)}`));
      }
    });
  });

  it("treats an organiser as the room once the key changes", async () => {
    await seed((adminDb) =>
      setDoc(doc(adminDb, "clubConfig", "organiserKey"), {
        key: "a-brand-new-key-0000000000000000",
      }),
    );
    await assertFails(write(db, { listed: false }));
    await assertSucceeds(addRequest(db, "still-room"));
  });
});

describe("organisers/{uid}", () => {
  const KEY = "0123456789abcdef0123456789abcdef";
  const OLD_KEY = "ffffffffffffffffffffffffffffffff";

  const as = (uid: string) => modular(testEnv.authenticatedContext(uid).firestore());

  const row = (overrides: Doc = {}): Doc => ({
    name: "Alex",
    createdAt: serverTimestamp(),
    key: KEY,
    ...overrides,
  });

  const setKey = (key: string) =>
    seed((adminDb) => setDoc(doc(adminDb, "clubConfig", "organiserKey"), { key }));

  beforeEach(() => setKey(KEY));

  it("lets a phone register its own row with the current key", async () => {
    await assertSucceeds(setDoc(doc(as("alex"), "organisers", "alex"), row()));
  });

  it("rejects a wrong key", async () => {
    await assertFails(setDoc(doc(as("alex"), "organisers", "alex"), row({ key: OLD_KEY })));
  });

  it("rejects writing someone else's row", async () => {
    await assertFails(setDoc(doc(as("alex"), "organisers", "sam"), row()));
  });

  it("rejects an unauthenticated write, even with the right key", async () => {
    await assertFails(setDoc(doc(db, "organisers", "alex"), row()));
  });

  it("rejects extra keys", async () => {
    await assertFails(setDoc(doc(as("alex"), "organisers", "alex"), row({ admin: true })));
  });

  it("rejects a createdAt other than the server's time", async () => {
    await assertFails(setDoc(doc(as("alex"), "organisers", "alex"), row({ createdAt: NOW })));
  });

  it("rejects a missing, non-string or over-long name", async () => {
    const ref = doc(as("alex"), "organisers", "alex");
    const { name: _name, ...noName } = row();
    await assertFails(setDoc(ref, noName));
    await assertFails(setDoc(ref, row({ name: 42 })));
    await assertFails(setDoc(ref, row({ name: "x".repeat(61) })));
    await assertSucceeds(setDoc(ref, row({ name: "x".repeat(60) })));
  });

  it("denies every registration while no key is set", async () => {
    await seed((adminDb) => deleteDoc(doc(adminDb, "clubConfig", "organiserKey")));
    await assertFails(setDoc(doc(as("alex"), "organisers", "alex"), row()));
  });

  it("re-registers after a key change with the new key, never the old one", async () => {
    const ref = doc(as("alex"), "organisers", "alex");
    await assertSucceeds(setDoc(ref, row()));
    await setKey(OLD_KEY.replace(/f/g, "e"));
    await assertFails(setDoc(ref, row()));
    await assertSucceeds(setDoc(ref, row({ key: OLD_KEY.replace(/f/g, "e") })));
  });

  it("lets a phone read its own row, and only its own", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "organisers", "sam"), row({ createdAt: NOW })));
    await assertSucceeds(setDoc(doc(as("alex"), "organisers", "alex"), row()));
    await assertSucceeds(getDoc(doc(as("alex"), "organisers", "alex")));
    await assertFails(getDoc(doc(as("alex"), "organisers", "sam")));
    await assertFails(getDoc(doc(db, "organisers", "sam")));
    await assertFails(getDocs(collection(as("alex"), "organisers")));
  });

  it("never allows a delete: rows go from the console, and rotating the key is what removes anyone", async () => {
    await assertSucceeds(setDoc(doc(as("alex"), "organisers", "alex"), row()));
    await assertFails(deleteDoc(doc(as("alex"), "organisers", "alex")));
  });
});

describe("clubConfig/{doc}", () => {
  it("is closed to every client, signed in or not", async () => {
    await seed((adminDb) => setDoc(doc(adminDb, "clubConfig", "organiserKey"), { key: "k" }));
    const signedIn = modular(testEnv.authenticatedContext("alex").firestore());
    for (const client of [db, signedIn]) {
      await assertFails(getDoc(doc(client, "clubConfig", "organiserKey")));
      await assertFails(setDoc(doc(client, "clubConfig", "organiserKey"), { key: "mine" }));
    }
  });
});

describe("everything else", () => {
  it("is denied by default", async () => {
    await assertFails(setDoc(doc(db, "whatever", "x"), { a: 1 }));
    await assertFails(getDoc(doc(db, "whatever", "x")));
  });
});
