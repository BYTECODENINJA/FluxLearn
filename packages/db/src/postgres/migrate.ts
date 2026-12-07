import { readFileSync } from "node:fs";
import { Pool as NeonPool } from "@neondatabase/serverless";
import { Pool as PgPool } from "pg";
import { isLocalDatabaseUrl } from "./client.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error(
    "DATABASE_URL is required. Set it to your Neon URL or a local postgresql:// URL."
  );
  process.exit(1);
}

const sql = readFileSync(
  new URL("./001_identity.sql", import.meta.url),
  "utf8"
);

if (isLocalDatabaseUrl(databaseUrl)) {
  const pool = new PgPool({ connectionString: databaseUrl });
  try {
    await pool.query(sql);
    process.stdout.write("Local Postgres identity tables are ready.\n");
  } finally {
    await pool.end();
  }
} else {
  const pool = new NeonPool({ connectionString: databaseUrl });
  try {
    await pool.query(sql);
    process.stdout.write("Neon identity tables are ready.\n");
  } finally {
    await pool.end();
  }
}
