import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "../config/database.js";
import { logger } from "../utils/logger.js";

const migrationDirectory = fileURLToPath(new URL("../../database/migrations/", import.meta.url));

async function runMigrations() {
  await pool.execute(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       migration_name VARCHAR(255) NOT NULL,
       applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
       PRIMARY KEY (migration_name)
     ) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  const [rows] = await pool.execute("SELECT migration_name FROM schema_migrations");
  const applied = new Set(rows.map((row) => row.migration_name));
  const files = (await readdir(migrationDirectory))
    .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
    .sort();

  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }

    const sql = await readFile(new URL(`../../database/migrations/${file}`, import.meta.url), "utf8");
    const statements = sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((statement) => statement.trim())
      .filter(Boolean);

    const connection = await pool.getConnection();
    try {
      for (const statement of statements) {
        await connection.query(statement);
      }
      await connection.execute(
        "INSERT INTO schema_migrations (migration_name) VALUES (?)",
        [file],
      );
      console.info(`[stagepass-api] Applied ${file}`);
    } finally {
      connection.release();
    }
  }
}

try {
  await runMigrations();
  console.info("[stagepass-api] Database migrations are up to date");
} catch (error) {
  logger.error("Database migration failed", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
