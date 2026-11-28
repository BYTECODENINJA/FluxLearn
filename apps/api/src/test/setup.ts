// Boot a process-wide in-memory Mongo + a real Express app for integration
// tests. Each test gets a fresh database (jest-style `beforeEach`).

import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach } from "vitest";
import type { Application } from "express";
import { _resetMasterKeyCacheForTests } from "@fluxlearn/db";
import { _clearSchoolStatusCacheForTests } from "../services/school_status.js";

let mongo: MongoMemoryServer | null = null;
let app: Application | null = null;
let secretsReady = false;

export async function startTestEnv(): Promise<{ app: Application }> {
  process.env.NODE_ENV = "test";
  // Secrets are made once per test file. Tests call startTestEnv() again
  // mid-test (to reach the app); a fresh ENCRYPTION_MASTER_KEY then would make
  // every PII field written so far undecryptable.
  if (!secretsReady) {
    process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
    process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
    process.env.CSRF_SECRET = randomBytes(32).toString("hex");
    process.env.ENCRYPTION_MASTER_KEY = randomBytes(32).toString("base64");
    _resetMasterKeyCacheForTests();
    secretsReady = true;
  }
  process.env.LOG_LEVEL = "error";
  delete process.env.RESEND_API_KEY;
  delete process.env.SMTP_HOST;

  if (!mongo) {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri();
    await mongoose.connect(mongo.getUri());

    // Mongoose 9's autoIndex is fire-and-forget; race-prone in tests where
    // partial-unique indexes (idempotency, etc.) need to exist before the
    // first insert. Sync every registered model up-front.
    const allModels = mongoose.modelNames().map((n) => mongoose.model(n));
    await Promise.all(
      allModels.map((m) => m.syncIndexes().catch(() => undefined))
    );
  }

  if (!app) {
    const { buildApp } = await import("../app.js");
    const { loadServerEnv } = await import("@fluxlearn/config/server");
    app = buildApp(loadServerEnv());
  }

  // The app may register additional models after the first connection
  // (e.g. lazy imports). Re-sync indexes whenever new models appear.
  const known = mongoose.modelNames();
  await Promise.all(
    known.map((n) =>
      mongoose
        .model(n)
        .syncIndexes()
        .catch(() => undefined)
    )
  );

  return { app };
}

export async function cleanDb(): Promise<void> {
  _clearSchoolStatusCacheForTests();
  const { collections } = mongoose.connection;
  for (const key of Object.keys(collections)) {
    const col = collections[key];
    if (col) await col.deleteMany({});
  }
}

export async function teardownTestEnv(): Promise<void> {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  mongo = null;
  app = null;
  secretsReady = false;
}

// Re-export the vitest hooks pre-configured so test files stay terse.
export function bootIntegrationSuite(): void {
  beforeAll(async () => {
    await startTestEnv();
  });
  beforeEach(async () => {
    await cleanDb();
  });
  afterAll(async () => {
    await teardownTestEnv();
  });
}
