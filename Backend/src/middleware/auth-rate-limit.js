import { env } from "../config/env.js";
import { consumeAuthRateLimit } from "../services/auth-rate-limit-service.js";

export async function authRateLimit(request, response, next) {
  try {
    const buckets = [
      { scope: "ip", value: request.ip ?? request.socket.remoteAddress ?? "unknown" },
    ];
    if (
      typeof request.body?.email === "string" &&
      request.body.email.length <= 254 &&
      request.body.email.trim()
    ) {
      buckets.push({ scope: "email", value: request.body.email.trim().toLowerCase() });
    }

    const limits = await consumeAuthRateLimit(buckets);
    const blocked = limits.filter((limit) => limit.attempts > env.authRateLimitMax);
    if (blocked.length > 0) {
      const retryAfter = Math.max(
        ...blocked.map((limit) =>
          Math.ceil((limit.windowStartedAt.getTime() + env.authRateLimitWindowMs - Date.now()) / 1000),
        ),
      );
      response.set("Retry-After", String(Math.max(1, retryAfter)));
      response.status(429).json({
        error: "Too many authentication attempts. Try again later.",
        code: "RATE_LIMITED",
      });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}
