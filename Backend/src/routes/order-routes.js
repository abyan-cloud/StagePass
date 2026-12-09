import { Router } from "express";
import {
  createOrder,
  createPayment,
  getOrder,
  getOrders,
  getPaymentStatus,
  simulatePayment,
  midtransWebhook,
  refundOrder,
  reviewRefund,
} from "../controllers/order-controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import { requireTrustedOrigin } from "../middleware/require-trusted-origin.js";
import { notFound } from "../middleware/error-handler.js";
import { env } from "../config/env.js";

const orderRoutes = Router();

orderRoutes.post("/payments/webhooks/midtrans", midtransWebhook);
orderRoutes.patch(
  "/:orderId/refunds/:refundId",
  requireTrustedOrigin,
  requireAuth,
  requireRole("ADMIN"),
  reviewRefund,
);

if (env.devSimulatePayment) {
  orderRoutes.post(
    "/:orderId/payments/simulate",
    requireTrustedOrigin,
    requireAuth,
    requireRole("CUSTOMER"),
    simulatePayment,
  );
} else {
  orderRoutes.post("/:orderId/payments/simulate", notFound);
}

orderRoutes.use(requireAuth, requireRole("CUSTOMER"));
orderRoutes.get("/", getOrders);
orderRoutes.post("/", requireTrustedOrigin, createOrder);
orderRoutes.get("/:orderId", getOrder);
orderRoutes.post("/:orderId/payments", requireTrustedOrigin, createPayment);
orderRoutes.get("/:orderId/payments/status", getPaymentStatus);
orderRoutes.post("/:orderId/refunds", requireTrustedOrigin, refundOrder);

export default orderRoutes;
