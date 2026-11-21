import { checkDatabase } from "../services/health-service.js";
import { logger } from "../utils/logger.js";

export async function getHealth(_request, response) {
  try {
    await checkDatabase();
    response.status(200).json({ status: "ok", database: "connected" });
  } catch (error) {
    logger.error("Database health check failed", error);
    response.status(503).json({ status: "error", database: "unavailable" });
  }
}

