import { env } from "../config/env.js";
import { pool } from "../config/database.js";
import { readCookie } from "../utils/cookies.js";
import { createOpaqueToken, hashToken } from "../utils/crypto.js";

const cookieSameSite = env.sessionCookieSameSite.replace(/^\w/, (value) => value.toUpperCase());
const sessionTtlSeconds = env.sessionTtlHours * 60 * 60;

export function writeSessionCookie(response, token) {
  response.setHeader(
    "Set-Cookie",
    [
      `${env.sessionCookieName}=${token}`,
      "Path=/api",
      "HttpOnly",
      `SameSite=${cookieSameSite}`,
      `Max-Age=${sessionTtlSeconds}`,
      ...(env.sessionCookieSecure ? ["Secure"] : []),
    ].join("; "),
  );
}

export function clearSessionCookie(response) {
  response.setHeader(
    "Set-Cookie",
    [
      `${env.sessionCookieName}=`,
      "Path=/api",
      "HttpOnly",
      `SameSite=${cookieSameSite}`,
      "Max-Age=0",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      ...(env.sessionCookieSecure ? ["Secure"] : []),
    ].join("; "),
  );
}

export async function createSession(userId, executor = pool) {
  const token = createOpaqueToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + sessionTtlSeconds * 1000);
  await executor.execute(
    "INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    [tokenHash, userId, expiresAt],
  );
  return token;
}

export async function loadSession(request, executor = pool) {
  const token = readCookie(request, env.sessionCookieName);
  if (!token || !/^[A-Za-z0-9_-]{32,100}$/.test(token)) {
    return null;
  }

  const [rows] = await executor.execute(
    `SELECT u.id, u.name, u.email, r.role_code AS role
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     JOIN roles r ON r.id = u.role_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3)
       AND u.account_status = 'ACTIVE'
     LIMIT 1`,
    [hashToken(token)],
  );

  if (rows.length === 0) {
    return null;
  }

  const user = rows[0];
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    role: user.role,
  };
}

export async function revokeSession(request, executor = pool) {
  const token = readCookie(request, env.sessionCookieName);
  if (!token || !/^[A-Za-z0-9_-]{32,100}$/.test(token)) {
    return;
  }
  await executor.execute("DELETE FROM auth_sessions WHERE token_hash = ?", [hashToken(token)]);
}

export function getSessionTtlSeconds() {
  return sessionTtlSeconds;
}
