// Production builds indexes on boot (autoIndex is off there).
import { describe, expect, it } from "vitest";
import { Teacher } from "@fluxlearn/db";
import { bootIntegrationSuite } from "../test/setup.js";
import { ensureIndexesOnBoot } from "./db_indexes.js";

bootIntegrationSuite();

async function hasEmployeeIdIndex(): Promise<boolean> {
  const indexes = await Teacher.collection.indexes();
  return indexes.some((ix) => ix.unique === true && "employeeId" in ix.key);
}

describe("ensureIndexesOnBoot", () => {
  it("creates missing unique indexes in production", async () => {
    await Teacher.createCollection().catch(() => undefined);
    await Teacher.collection.dropIndexes();
    expect(await hasEmployeeIdIndex()).toBe(false);

    const result = await ensureIndexesOnBoot({ NODE_ENV: "production" });

    expect(result?.failed).toEqual([]);
    expect(result?.models).toBeGreaterThan(10);
    expect(await hasEmployeeIdIndex()).toBe(true);
  });

  it("does nothing outside production (autoIndex covers it)", async () => {
    expect(await ensureIndexesOnBoot({ NODE_ENV: "development" })).toBeNull();
  });
});
