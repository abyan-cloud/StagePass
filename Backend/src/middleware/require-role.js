import { HttpError } from "../utils/http-error.js";

export function requireRole(...allowedRoles) {
  if (allowedRoles.length === 0) {
    throw new Error("requireRole needs at least one role");
  }
  return function roleAuthorization(request, _response, next) {
    if (!request.auth || !allowedRoles.includes(request.auth.role)) {
      next(new HttpError(403, "You do not have permission to perform this action", "FORBIDDEN"));
      return;
    }
    next();
  };
}
