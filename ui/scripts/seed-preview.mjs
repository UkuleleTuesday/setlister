// Seeds a test database (README > Test data) so a PR preview opens onto a
// sample night and its organiser link works. Create-only: a document that
// exists is left as testers made it, so this is safe to run on every deploy.
//
//   FIRESTORE_DATABASE=preview ACCESS_TOKEN=$(gcloud auth print-access-token) \
//     node scripts/seed-preview.mjs
//
// FIRESTORE_EMULATOR_HOST=127.0.0.1:8081 targets the emulator instead.

import testData from "../test-data.json" with { type: "json" };

const PROJECT = process.env.FIRESTORE_PROJECT || "songbook-generator";
const DATABASE = process.env.FIRESTORE_DATABASE || "";
const EMULATOR = process.env.FIRESTORE_EMULATOR_HOST;
// "owner" is the emulator's rules bypass.
const TOKEN = EMULATOR ? "owner" : process.env.ACCESS_TOKEN;

if (!DATABASE || DATABASE === "(default)") {
  throw new Error("FIRESTORE_DATABASE must name a test database, never production's.");
}
if (!TOKEN) throw new Error("ACCESS_TOKEN is unset.");

const BASE = EMULATOR ? `http://${EMULATOR}` : "https://firestore.googleapis.com";
const DOCS = `${BASE}/v1/projects/${PROJECT}/databases/${DATABASE}/documents`;

const SESSION_ID = "sample-ukulele";

function value(v) {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (Number.isInteger(v)) return { integerValue: String(v) };
  if (typeof v === "number") return { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  return { mapValue: { fields: fields(v) } };
}

function fields(obj) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, value(v)]));
}

/** Last Tuesday at 20:00 UTC, at least a day back, so it reads as a past night. */
function lastTuesday(now) {
  const d = new Date(now);
  d.setUTCHours(20, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - 1);
  while (d.getUTCDay() !== 2) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

// From the current songbook. Pages drift between editions; it's a past night.
const SONGS = [
  { id: "9-to-5-dolly-parton", title: "9 to 5", artist: "Dolly Parton", page: 4 },
  { id: "friday-i-m-in-love-the-cure", title: "Friday I'm In Love", artist: "The Cure", page: 44 },
  { id: "zombie-the-cranberries", title: "Zombie", artist: "The Cranberries", page: 127 },
  { id: "jolene-dolly-parton", title: "Jolene", artist: "Dolly Parton", page: 62 },
];

function row(i, song, start) {
  const display = `${song.title} - ${song.artist}`;
  return {
    uid: `sample${i}`,
    source: "manual",
    addedBy: "Setlister",
    raw_title: display,
    raw_page: song.page,
    notes: null,
    crossed_out: false,
    status: "confirmed",
    method: "none",
    confidence: 1,
    match: { ...song, display },
    alternatives: [],
    explanation: "Added manually",
    removed: false,
    played: true,
    binned: false,
    playedAt: new Date(start.getTime() + (i + 1) * 15 * 60_000).toISOString(),
  };
}

function sampleNight(now) {
  const start = lastTuesday(now);
  const rows = SONGS.map((song, i) => row(i, song, start));
  return {
    session: {
      v: 1,
      rows: Object.fromEntries(rows.map((r) => [r.uid, r])),
      upNextOrder: rows.map((r) => r.uid),
      requestsOrder: [],
      edition: { id: "current", title: "Ukulele Tuesday - Current Songbook" },
      createdBy: "Setlister",
      listed: true,
      blurb: "A sample night to poke at",
      votes: {},
      createdAt: start,
      updatedAt: start,
    },
    index: { v: 1, createdBy: "Setlister", createdAt: start, blurb: "A sample night to poke at" },
  };
}

async function create(collection, id, data) {
  const res = await fetch(`${DOCS}/${collection}?documentId=${id}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: fields(data) }),
  });
  if (res.status === 409) return console.log(`${collection}/${id}: exists, left alone`);
  if (!res.ok) throw new Error(`${collection}/${id}: ${res.status} ${await res.text()}`);
  console.log(`${collection}/${id}: created`);
}

const { session, index } = sampleNight(Date.now());
await create("clubConfig", "organiserKey", { key: testData.organiserKey });
await create("sessions", SESSION_ID, session);
await create("sessionIndex", SESSION_ID, index);
