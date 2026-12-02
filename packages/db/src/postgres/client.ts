import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema.js";

export type IdentityDatabase = NeonHttpDatabase<typeof schema>;

let cached: IdentityDatabase | null = null;
let cachedUrl: string | null = null;

/** One Neon HTTP client per process. Callers pass the URL from the typed env loader. */
export function getIdentityDb(databaseUrl: string): IdentityDatabase {
  if (cached && cachedUrl === databaseUrl) return cached;
  const sql = neon(databaseUrl);
  cached = drizzle(sql, { schema });
  cachedUrl = databaseUrl;
  return cached;
}
