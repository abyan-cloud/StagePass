import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import apiRoutes from "./routes/index.js";

export const app = express();

app.set("trust proxy", env.trustProxyHops);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origin === env.frontendOrigin) {
        callback(null, true);
        return;
      }
      const error = new Error("Origin is not allowed by CORS");
      error.status = 403;
      error.code = "CORS_ORIGIN_DENIED";
      callback(error);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Idempotency-Key", "X-Request-Id"],
  }),
);
app.use(express.json({ limit: "100kb" }));
app.use("/api", apiRoutes);
app.use(notFound);
app.use(errorHandler);

