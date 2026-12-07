import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzleNode } from "drizzle-orm/node-postgres";
import type { NeonHttpQueryResultHKT } from "drizzle-orm/neon-http";
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema.js";

export type IdentityDatabase = PgDatabase<
  NeonHttpQueryResultHKT | NodePgQueryResultHKT,
  typeof schema
>;

type Cached = { url: string; db: IdentityDatabase; pool?: Pool };

let cached: Cached | null = null;

/**
 * Local `postgresql://...@127.0.0.1` URLs use standard TCP (node-postgres).
 * Everything else is assumed to be Neon and uses the HTTP serverless driver.
 */
export function isLocalDatabaseUrl(databaseUrl: string): boolean {
  try {
    const { hostname } = new URL(databaseUrl);
    return (
      hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
    );
  } catch {
    return false;
  }
}

/** One client per process. Callers pass the URL from the typed env loader. */
export function getIdentityDb(databaseUrl: string): IdentityDatabase {
  if (cached && cached.url === databaseUrl) return cached.db;

  if (isLocalDatabaseUrl(databaseUrl)) {
    const pool = new Pool({ connectionString: databaseUrl });
    cached = { url: databaseUrl, db: drizzleNode(pool, { schema }), pool };
  } else {
    const sql = neon(databaseUrl);
    cached = { url: databaseUrl, db: drizzleNeon(sql, { schema }) };
  }
  return cached.db;
}
