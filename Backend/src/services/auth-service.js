import bcrypt from "bcryptjs";
import { pool } from "../config/database.js";
import { withTransaction } from "../config/transaction.js";
import { HttpError } from "../utils/http-error.js";
import { createOpaqueToken } from "../utils/crypto.js";
import { clearAuthRateLimit } from "./auth-rate-limit-service.js";
import { createSession } from "./session-service.js";

const bcryptRounds = 12;
let dummyHashPromise;

async function compareAgainstDummy(password) {
  dummyHashPromise ??= bcrypt.hash(createOpaqueToken(), bcryptRounds);
  await bcrypt.compare(password, await dummyHashPromise);
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
  };
}

export async function registerCustomer({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, bcryptRounds);

  return withTransaction(async (connection) => {
    const [roles] = await connection.execute(
      "SELECT id FROM roles WHERE role_code = 'CUSTOMER' LIMIT 1",
    );
    if (roles.length === 0) {
      throw new Error("CUSTOMER role is missing; apply the StagePass database schema");
    }

    const [result] = await connection.execute(
      `INSERT INTO users (role_id, name, email, password_hash)
       VALUES (?, ?, ?, ?)`,
      [roles[0].id, name, email, passwordHash],
    );
    const user = { id: result.insertId, name, email, role: "CUSTOMER" };
    const token = await createSession(user.id, connection);
    return { user, token };
  });
}

export async function loginWithPassword({ email, password }) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.password_hash, u.account_status, r.role_code AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.email = ?
     LIMIT 1`,
    [email],
  );

  const user = rows[0];
  if (!user) {
    await compareAgainstDummy(password);
    throw new HttpError(401, "Email or password is incorrect", "INVALID_CREDENTIALS");
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches || user.account_status !== "ACTIVE") {
    throw new HttpError(401, "Email or password is incorrect", "INVALID_CREDENTIALS");
  }

  await clearAuthRateLimit("email", email);
  const token = await createSession(user.id);
  return { user: publicUser(user), token };
}

export async function getUserById(userId, executor = pool) {
  const [rows] = await executor.execute(
    `SELECT u.id, u.name, u.email, r.role_code AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = ? AND u.account_status = 'ACTIVE'
     LIMIT 1`,
    [userId],
  );
  return rows[0] ? publicUser(rows[0]) : null;
}
