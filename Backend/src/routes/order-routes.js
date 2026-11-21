import { Router } from "express";
import { createOrder, getOrder, payOrder, refundOrder } from "../controllers/order-controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";

const orderRoutes = Router();

orderRoutes.use(requireAuth, requireRole("CUSTOMER"));
orderRoutes.post("/", createOrder);
orderRoutes.get("/:orderId", getOrder);
orderRoutes.post("/:orderId/simulate-payment", payOrder);
orderRoutes.post("/:orderId/refunds", refundOrder);

export default orderRoutes;
