import { createHmac } from "node:crypto";
import { env } from "../config/env.js";
import { pool } from "../config/database.js";

let lastCleanupAt = 0;

function hashBucket(scope, value) {
  return createHmac("sha256", env.authRateLimitSecret)
    .update(`${scope}:${value}`, "utf8")
    .digest("hex");
}

export async function consumeAuthRateLimit(buckets) {
  const now = new Date();
  const windowThreshold = new Date(now.getTime() - env.authRateLimitWindowMs);
  const limits = [];

  if (now.getTime() - lastCleanupAt >= env.authRateLimitWindowMs) {
    await pool.execute(
      "DELETE FROM auth_rate_limits WHERE window_started_at <= ? ORDER BY window_started_at LIMIT 1000",
      [windowThreshold],
    );
    lastCleanupAt = now.getTime();
  }

  for (const bucket of buckets) {
    const bucketHash = hashBucket(bucket.scope, bucket.value);
    await pool.execute(
      `INSERT INTO auth_rate_limits (bucket_hash, window_started_at, attempts)
       VALUES (?, ?, 1)
       ON DUPLICATE KEY UPDATE
         attempts = IF(window_started_at <= ?, 1, LEAST(attempts + 1, 2147483647)),
         window_started_at = IF(window_started_at <= ?, ?, window_started_at)`,
      [bucketHash, now, windowThreshold, windowThreshold, now],
    );
    const [rows] = await pool.execute(
      "SELECT attempts, window_started_at AS windowStartedAt FROM auth_rate_limits WHERE bucket_hash = ?",
      [bucketHash],
    );
    limits.push({
      attempts: Number(rows[0].attempts),
      windowStartedAt: new Date(rows[0].windowStartedAt),
    });
  }

  return limits;
}

export async function clearAuthRateLimit(scope, value) {
  await pool.execute("DELETE FROM auth_rate_limits WHERE bucket_hash = ?", [hashBucket(scope, value)]);
}

