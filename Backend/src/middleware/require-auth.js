import { loadSession } from "../services/session-service.js";
import { HttpError } from "../utils/http-error.js";

export async function requireAuth(request, _response, next) {
  try {
    const session = await loadSession(request);
    if (!session) {
      throw new HttpError(401, "Authentication is required", "UNAUTHENTICATED");
    }
    request.auth = session;
    next();
  } catch (error) {
    next(error);
  }
}
