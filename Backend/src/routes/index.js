import { Router } from "express";
import authRoutes from "./auth-routes.js";
import checkinRoutes from "./checkin-routes.js";
import eventRoutes from "./event-routes.js";
import healthRoutes from "./health-routes.js";
import orderRoutes from "./order-routes.js";

const apiRoutes = Router();

apiRoutes.use("/health", healthRoutes);
apiRoutes.use("/auth", authRoutes);
apiRoutes.use("/events", eventRoutes);
apiRoutes.use("/orders", orderRoutes);
apiRoutes.use("/check-ins", checkinRoutes);

export default apiRoutes;

