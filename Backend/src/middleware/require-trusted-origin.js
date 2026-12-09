import { env } from "../config/env.js";
import { HttpError } from "../utils/http-error.js";

export function requireTrustedOrigin(request, _response, next) {
  const origin = request.get("Origin");
  if (origin && origin !== env.frontendOrigin) {
    next(new HttpError(403, "Request origin is not allowed", "CORS_ORIGIN_DENIED"));
    return;
  }
  next();
}
