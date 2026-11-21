import { pool } from "../config/database.js";
import { logger } from "../utils/logger.js";

try {
  const [rows] = await pool.execute("SELECT VERSION() AS version");
  console.info(`[stagepass-api] MySQL connected (${rows[0].version})`);
} catch (error) {
  logger.error("MySQL connection check failed", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
