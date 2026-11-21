import { createServer } from "node:http";
import { app } from "./app.js";
import { pool } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";

const server = createServer(app);

server.listen(env.port, () => {
  logger.info(`API listening on http://localhost:${env.port}`);
});

server.on("error", (error) => {
  logger.error("API server failed to start", error);
  process.exitCode = 1;
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  });
}

