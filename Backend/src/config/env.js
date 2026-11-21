import "dotenv/config";

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function integer(name, fallback, min, max) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function boolean(name, fallback) {
  const value = process.env[name];
  if (value === undefined) {
    return fallback;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  throw new Error(`${name} must be true or false`);
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const sameSite = (process.env.SESSION_COOKIE_SAME_SITE ?? "lax").toLowerCase();
if (!["strict", "lax", "none"].includes(sameSite)) {
  throw new Error("SESSION_COOKIE_SAME_SITE must be strict, lax, or none");
}

const cookieSecure = boolean("SESSION_COOKIE_SECURE", nodeEnv === "production");
if (sameSite === "none" && !cookieSecure) {
  throw new Error("SESSION_COOKIE_SECURE must be true when SameSite is none");
}

const sessionCookieName = process.env.SESSION_COOKIE_NAME ?? "stagepass.sid";
if (!/^[A-Za-z0-9._-]+$/.test(sessionCookieName)) {
  throw new Error("SESSION_COOKIE_NAME contains unsupported characters");
}

export const env = {
  nodeEnv,
  port: integer("PORT", 5000, 1, 65535),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000",
  sessionCookieName,
  sessionCookieSameSite: sameSite,
  sessionCookieSecure: cookieSecure,
  sessionTtlHours: integer("SESSION_TTL_HOURS", 168, 1, 720),
  authRateLimitWindowMs: integer("AUTH_RATE_LIMIT_WINDOW_MS", 900000, 1000, 86400000),
  authRateLimitMax: integer("AUTH_RATE_LIMIT_MAX", 10, 1, 1000),
  reservationTtlMinutes: integer("RESERVATION_TTL_MINUTES", 10, 1, 60),
  mysql: {
    host: required("MYSQL_HOST"),
    port: integer("MYSQL_PORT", 3306, 1, 65535),
    user: required("MYSQL_USER"),
    password: process.env.MYSQL_PASSWORD ?? "",
    database: required("MYSQL_DATABASE"),
    connectionLimit: integer("MYSQL_CONNECTION_LIMIT", 10, 1, 100),
  },
};

