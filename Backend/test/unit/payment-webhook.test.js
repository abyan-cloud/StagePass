import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { env } from "../../src/config/env.js";
import { MAX_TICKETS_PER_ORDER } from "../../src/config/order-policy.js";

test("Midtrans webhook signature requires the exact signed fields", async () => {
  const { verifyMidtransSignature } = await import("../../src/services/order-service.js");
  const serverKey = "sandbox-server-key";
  const orderId = "123e4567-e89b-12d3-a456-426614174000";
  const statusCode = "200";
  const grossAmount = "250000.00";
  const signatureKey = createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");

  assert.equal(
    verifyMidtransSignature({ order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: signatureKey }, serverKey),
    true,
  );
  assert.equal(
    verifyMidtransSignature({ order_id: orderId, status_code: statusCode, gross_amount: "250001.00", signature_key: signatureKey }, serverKey),
    false,
  );
  assert.equal(
    verifyMidtransSignature({ order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: "invalid" }, serverKey),
    false,
  );
});

test(
  "orders and payment attempts are blocked cleanly when Midtrans credentials are missing",
  {
    skip: env.devSimulatePayment || env.midtransServerKey || env.midtransClientKey
      ? "Development simulation or Midtrans credentials are configured"
      : false,
  },
  async () => {
    const { createPaymentTransaction, createReservation } = await import("../../src/services/order-service.js");
    const unavailable = (error) =>
      error.code === "PAYMENT_GATEWAY_NOT_CONFIGURED" &&
      error.message === "Pembayaran sementara belum tersedia. Silakan coba kembali nanti.";

    await assert.rejects(createReservation(1, []), unavailable);
    await assert.rejects(createPaymentTransaction(1, "1"), unavailable);
  },
);

test(
  "payment simulation is rejected when the development flag is disabled",
  { skip: env.devSimulatePayment ? "Development payment simulation is enabled" : false },
  async () => {
    const { simulatePaymentForUser } = await import("../../src/services/order-service.js");
    await assert.rejects(
      simulatePaymentForUser(1, "1"),
      (error) => error.status === 404 && error.code === "ROUTE_NOT_FOUND",
    );
  },
);

test("order service rejects a combined quantity above the configured limit before touching inventory", async () => {
  const { createReservation } = await import("../../src/services/order-service.js");
  const overLimitItems = Array.from(
    { length: Math.ceil((MAX_TICKETS_PER_ORDER + 1) / 10) },
    (_, index) => ({
      ticketCategoryId: index + 1,
      quantity: Math.min(10, MAX_TICKETS_PER_ORDER + 1 - index * 10),
    }),
  );
  await assert.rejects(
    createReservation(1, overLimitItems),
    (error) => error.code === "ORDER_LIMIT_EXCEEDED",
  );
});

test("category maximum and available inventory are enforced independently", async () => {
  const { validateCategoryOrder } = await import("../../src/services/order-service.js");
  const category = {
    max_per_order: 2,
    quantity_total: 10,
    quantity_sold: 1,
    quantity_reserved: 1,
  };

  assert.doesNotThrow(() => validateCategoryOrder({ quantity: 2 }, category));
  assert.throws(
    () => validateCategoryOrder({ quantity: 3 }, category),
    (error) => error.status === 400 && error.code === "CATEGORY_ORDER_LIMIT_EXCEEDED",
  );
  assert.throws(
    () => validateCategoryOrder(
      { quantity: 2 },
      { ...category, quantity_total: 2, quantity_sold: 1, quantity_reserved: 0 },
    ),
    (error) => error.status === 409 && error.code === "INSUFFICIENT_INVENTORY",
  );
});

test("manual refund review only permits requested approval/rejection and approved completion", async () => {
  const { assertRefundTransition } = await import("../../src/services/order-service.js");

  assert.doesNotThrow(() => assertRefundTransition("REQUESTED", "APPROVED"));
  assert.doesNotThrow(() => assertRefundTransition("REQUESTED", "REJECTED"));
  assert.doesNotThrow(() => assertRefundTransition("APPROVED", "COMPLETED"));
  assert.throws(
    () => assertRefundTransition("REQUESTED", "COMPLETED"),
    (error) => error.code === "INVALID_REFUND_TRANSITION",
  );
  assert.throws(
    () => assertRefundTransition("COMPLETED", "APPROVED"),
    (error) => error.code === "INVALID_REFUND_TRANSITION",
  );
});
