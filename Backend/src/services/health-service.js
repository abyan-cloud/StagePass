import { pool } from "../config/database.js";

export async function checkDatabase() {
  await pool.execute("SELECT 1");
}

