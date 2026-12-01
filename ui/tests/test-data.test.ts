import { afterEach, describe, expect, it, vi } from "vitest";

async function load(database?: string) {
  vi.resetModules();
  if (database !== undefined) vi.stubEnv("VITE_FIRESTORE_DATABASE", database);
  const [config, testData] = await Promise.all([
    import("../firebase-config.js"),
    import("../test-data.js"),
  ]);
  return { database: config.firestoreDatabase, ...testData };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("test data", () => {
  it("is production's database when the build names none", async () => {
    const { database, isTestData, storageKey } = await load();
    expect(database).toBe("(default)");
    expect(isTestData).toBe(false);
    expect(storageKey("setlister.organiser.v1")).toBe("setlister.organiser.v1");
  });

  it("treats an empty name as unset", async () => {
    const { database, isTestData } = await load("");
    expect(database).toBe("(default)");
    expect(isTestData).toBe(false);
  });

  it("keeps a test build's storage apart from production's on the same origin", async () => {
    const { database, isTestData, storageKey } = await load("preview");
    expect(database).toBe("preview");
    expect(isTestData).toBe(true);
    expect(storageKey("setlister.organiser.v1")).toBe("preview:setlister.organiser.v1");
  });
});
