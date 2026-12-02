import { loadServerEnv } from "@fluxlearn/config/server";
import {
  markIdentityVerified as markRow,
  recordIdentityVerification as recordRow,
  syncIdentity as syncRow,
  type IdentitySnapshot,
} from "@fluxlearn/db/postgres";
import { logger } from "../../utils/logger.js";

function databaseUrl(): string | null {
  return loadServerEnv().DATABASE_URL ?? null;
}

async function trySync(
  label: string,
  run: (url: string) => Promise<void>
): Promise<void> {
  const url = databaseUrl();
  if (!url) return;
  try {
    await run(url);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn({ err: message }, `[identity] ${label}`);
  }
}

export async function syncIdentity(snapshot: IdentitySnapshot): Promise<void> {
  await trySync("Neon sync skipped", (url) => syncRow(url, snapshot));
}

export async function recordIdentityVerification(
  mongoUserId: string,
  tokenHash: string,
  codeHash: string,
  expiresAt: Date
): Promise<void> {
  await trySync("could not record verification", (url) =>
    recordRow(url, mongoUserId, tokenHash, codeHash, expiresAt)
  );
}

export async function markIdentityVerified(mongoUserId: string): Promise<void> {
  await trySync("could not mark verified", (url) => markRow(url, mongoUserId));
}
