import bcrypt from "bcryptjs";
import { pool } from "../config/database.js";
import { logger } from "../utils/logger.js";

async function createSeedAccount(roleCode, envPrefix) {
  const emailValue = process.env[`${envPrefix}_EMAIL`];
  const password = process.env[`${envPrefix}_PASSWORD`];
  if (!emailValue && !password) {
    return null;
  }
  if (!emailValue || !password) {
    throw new Error(`Both ${envPrefix}_EMAIL and ${envPrefix}_PASSWORD must be set`);
  }
  if (Buffer.byteLength(password, "utf8") < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(`${envPrefix}_PASSWORD must contain 12 to 72 UTF-8 bytes`);
  }

  const email = emailValue.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error(`${envPrefix}_EMAIL is invalid`);
  }

  const [roles] = await pool.execute(
    "SELECT id FROM roles WHERE role_code = ? LIMIT 1",
    [roleCode],
  );
  if (roles.length === 0) {
    throw new Error("Roles are missing; apply the StagePass database schema first");
  }

  const [existingUsers] = await pool.execute(
    `SELECT u.id, r.role_code AS role
     FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.email = ? LIMIT 1`,
    [email],
  );
  if (existingUsers.length > 0) {
    if (existingUsers[0].role !== roleCode) {
      throw new Error(`Existing account ${email} is not a ${roleCode} account; refusing to promote it`);
    }
    return existingUsers[0].id;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const name = process.env[`${envPrefix}_NAME`]?.trim() || `Development ${roleCode}`;
  const [result] = await pool.execute(
    "INSERT INTO users (role_id, name, email, password_hash) VALUES (?, ?, ?, ?)",
    [roles[0].id, name, email, passwordHash],
  );
  return result.insertId;
}

try {
  const adminId = await createSeedAccount("ADMIN", "DEV_ADMIN");
  const staffId = await createSeedAccount("STAFF", "DEV_STAFF");

  if (!adminId && !staffId) {
    throw new Error("Set DEV_ADMIN_* or DEV_STAFF_* environment variables to seed an account");
  }

  if (staffId) {
    const [events] = await pool.execute(
      "SELECT id FROM events WHERE status = 'PUBLISHED' ORDER BY starts_at ASC LIMIT 1",
    );
    if (events.length > 0) {
      await pool.execute(
        `INSERT IGNORE INTO staff_event_assignments (user_id, event_id, assigned_by)
         VALUES (?, ?, ?)`,
        [staffId, events[0].id, adminId ?? null],
      );
    }
  }

  console.info("[stagepass-api] Development accounts seeded without printing credentials");
} catch (error) {
  logger.error("Development account seeding failed", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
