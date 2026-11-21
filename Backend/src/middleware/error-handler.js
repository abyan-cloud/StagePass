import { HttpError } from "../utils/http-error.js";
import { logger } from "../utils/logger.js";

export function notFound(_request, response) {
  response.status(404).json({ error: "Route not found", code: "ROUTE_NOT_FOUND" });
}

export function errorHandler(error, _request, response, next) {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.message, code: error.code });
    return;
  }

  if (error?.code === "ER_DUP_ENTRY") {
    response.status(409).json({ error: "A record with the same unique value already exists", code: "DUPLICATE_RECORD" });
    return;
  }

  if (error?.type === "entity.parse.failed") {
    response.status(400).json({ error: "Request body must contain valid JSON", code: "INVALID_JSON" });
    return;
  }

  const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500;
  if (status === 500) {
    logger.error("Request failed", error);
    response.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
    return;
  }

  response.status(status).json({
    error: status === 403 ? "Request origin is not allowed" : "Request could not be processed",
    code: error?.code ?? "REQUEST_REJECTED",
  });
}

