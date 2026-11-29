// One-shot backfill for the User.roleKeys denormalized cache.
//
//   pnpm --filter @fluxlearn/api run sync-role-keys
//
// New writes are auto-synced by the UserRole Mongoose post-hooks. This script
// is for the one-time backfill of existing users whose documents predate the
// roleKeys field. Safe to run any time - it just rewrites the cache.

import "../load-env.js"; // must stay first: loads env files before other modules read them

import { loadServerEnv } from "@fluxlearn/config/server";
import { connectDb, disconnectDb } from "@fluxlearn/db";
import { syncRoleKeysForAll } from "../services/rbac/sync_role_key.js";
import { logger } from "../utils/logger.js";

async function main(): Promise<void> {
  const env = loadServerEnv();
  await connectDb(env.MONGODB_URI);
  const { updated } = await syncRoleKeysForAll();
  logger.info({ updated }, "roleKeys backfill complete");
  await disconnectDb();
}

main().catch((err: unknown) => {
  logger.fatal(
    { err: err instanceof Error ? err.message : err },
    "sync-role-keys failed"
  );
  process.exit(1);
});
