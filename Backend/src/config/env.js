import { randomBytes } from "node:crypto";
import "./load-env.js";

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
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";
const mysqlPassword = process.env.MYSQL_PASSWORD ?? "";
if (nodeEnv === "production") {
  let frontendUrl;
  try {
    frontendUrl = new URL(frontendOrigin);
  } catch {
    throw new Error("FRONTEND_ORIGIN must be a valid HTTPS origin in production");
  }
  if (frontendUrl.protocol !== "https:" || frontendUrl.origin !== frontendOrigin) {
    throw new Error("FRONTEND_ORIGIN must be an HTTPS origin without a path in production");
  }
  if (!mysqlPassword.trim()) {
    throw new Error("MYSQL_PASSWORD must be set in production");
  }
}
const configuredAuthRateLimitSecret = process.env.AUTH_RATE_LIMIT_SECRET?.trim();
if (
  nodeEnv === "production" &&
  (!configuredAuthRateLimitSecret || Buffer.byteLength(configuredAuthRateLimitSecret, "utf8") < 32)
) {
  throw new Error("AUTH_RATE_LIMIT_SECRET must contain at least 32 bytes in production");
}
const sameSite = (process.env.SESSION_COOKIE_SAME_SITE ?? "lax").toLowerCase();
if (!["strict", "lax", "none"].includes(sameSite)) {
  throw new Error("SESSION_COOKIE_SAME_SITE must be strict, lax, or none");
}

const cookieSecure = boolean("SESSION_COOKIE_SECURE", nodeEnv === "production");
if (nodeEnv === "production" && !cookieSecure) {
  throw new Error("SESSION_COOKIE_SECURE must be true in production");
}
if (sameSite === "none" && !cookieSecure) {
  throw new Error("SESSION_COOKIE_SECURE must be true when SameSite is none");
}

const sessionCookieName = process.env.SESSION_COOKIE_NAME ?? "stagepass.sid";
if (!/^[A-Za-z0-9._-]+$/.test(sessionCookieName)) {
  throw new Error("SESSION_COOKIE_NAME contains unsupported characters");
}

const midtransServerKey = process.env.MIDTRANS_SERVER_KEY?.trim() || null;
const midtransClientKey = process.env.MIDTRANS_CLIENT_KEY?.trim() || null;
const midtransIsProduction = boolean("MIDTRANS_IS_PRODUCTION", false);
const devSimulatePayment = boolean("DEV_SIMULATE_PAYMENT", false) && nodeEnv !== "production";
if (midtransIsProduction && (!midtransServerKey || !midtransClientKey)) {
  throw new Error("Production Midtrans mode requires both server and client keys");
}

export const env = {
  nodeEnv,
  port: integer("PORT", 5000, 1, 65535),
  frontendOrigin,
  trustProxyHops: integer("TRUST_PROXY_HOPS", 0, 0, 10),
  authRateLimitSecret: configuredAuthRateLimitSecret ?? randomBytes(32).toString("base64url"),
  sessionCookieName,
  sessionCookieSameSite: sameSite,
  sessionCookieSecure: cookieSecure,
  sessionTtlHours: integer("SESSION_TTL_HOURS", 168, 1, 720),
  authRateLimitWindowMs: integer("AUTH_RATE_LIMIT_WINDOW_MS", 900000, 1000, 86400000),
  authRateLimitMax: integer("AUTH_RATE_LIMIT_MAX", 10, 1, 1000),
  reservationTtlMinutes: integer("RESERVATION_TTL_MINUTES", 10, 1, 60),
  midtransServerKey,
  midtransClientKey,
  midtransIsProduction,
  devSimulatePayment,
  midtransMerchantId: process.env.MIDTRANS_MERCHANT_ID?.trim() || null,
  midtransEnabledPayments: (process.env.MIDTRANS_ENABLED_PAYMENTS ?? "bank_transfer,gopay,qris,shopeepay,cstore")
    .split(",")
    .map((method) => method.trim())
    .filter(Boolean),
  mysql: {
    host: required("MYSQL_HOST"),
    port: integer("MYSQL_PORT", 3306, 1, 65535),
    user: required("MYSQL_USER"),
    password: mysqlPassword,
    database: required("MYSQL_DATABASE"),
    connectionLimit: integer("MYSQL_CONNECTION_LIMIT", 10, 1, 100),
    queueLimit: integer("MYSQL_QUEUE_LIMIT", 100, 1, 10000),
  },
};

