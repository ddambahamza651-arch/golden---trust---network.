import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const migrationLock = [1073741824, 1982];

async function applyMigrations(): Promise<void> {
  const { database } = await import("./config/database");
  const client = await database.connect();
  let lockAcquired = false;

  try {
    await client.query("SELECT pg_advisory_lock($1, $2)", migrationLock);
    lockAcquired = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const migrationsDirectory = path.resolve(process.cwd(), "database/migrations");
    const migrations = (await readdir(migrationsDirectory))
      .filter((name) => /^\d+_[\w-]+\.sql$/.test(name))
      .sort();

    for (const name of migrations) {
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE name = $1",
        [name]
      );
      if (applied.rowCount) {
        continue;
      }

      const sql = await readFile(path.join(migrationsDirectory, name), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await client.query("COMMIT");
        console.info(`Applied database migration: ${name}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    try {
      if (lockAcquired) {
        await client.query("SELECT pg_advisory_unlock($1, $2)", migrationLock);
      }
    } finally {
      client.release();
      await database.end();
    }
  }
}

if (process.env.DEMO_MODE === "true") {
  console.info("Skipping database migrations in demo mode.");
} else {
  applyMigrations().catch((error: unknown) => {
    console.error("Database migration failed:", error);
    process.exitCode = 1;
  });
}
