import { readFileSync } from "node:fs";
import { Pool } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error(
    "DATABASE_URL is required. Copy it from the Neon dashboard into test.env."
  );
  process.exit(1);
}

const sql = readFileSync(
  new URL("./001_identity.sql", import.meta.url),
  "utf8"
);
const pool = new Pool({ connectionString: databaseUrl });

try {
  await pool.query(sql);
  process.stdout.write("Neon identity tables are ready.\n");
} finally {
  await pool.end();
}
