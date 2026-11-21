import { env } from "../config/env.js";

const requestCounts = new Map();
let lastCleanupAt = 0;

export function authRateLimit(request, response, next) {
  const now = Date.now();
  if (now - lastCleanupAt > env.authRateLimitWindowMs) {
    for (const [key, bucket] of requestCounts) {
      if (bucket.resetAt <= now) {
        requestCounts.delete(key);
      }
    }
    lastCleanupAt = now;
  }

  const key = request.ip ?? request.socket.remoteAddress ?? "unknown";
  let bucket = requestCounts.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + env.authRateLimitWindowMs };
    requestCounts.set(key, bucket);
  }

  if (bucket.count >= env.authRateLimitMax) {
    response.set("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000)));
    response.status(429).json({
      error: "Too many authentication attempts. Try again later.",
      code: "RATE_LIMITED",
    });
    return;
  }

  bucket.count += 1;
  next();
}
