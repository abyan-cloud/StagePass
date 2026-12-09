import {
  createPaymentTransaction,
  createReservation,
  getOrderForUser,
  getPaymentStatusForUser,
  simulatePaymentForUser,
  handleMidtransNotification,
  listOrdersForUser,
  reviewRefundRequest,
  requestRefund,
} from "../services/order-service.js";
import {
  parseIdempotencyKey,
  parseOrderId,
  parseRefundDecision,
  parseRefundId,
  parseRefundRequest,
  parseReservation,
  parseSimulatedPaymentMethod,
} from "../validators/auth-validator.js";
import { HttpError } from "../utils/http-error.js";

export async function createOrder(request, response) {
  const { items } = parseReservation(request.body);
  const idempotencyKey = parseIdempotencyKey(request.get("Idempotency-Key"));
  const order = await createReservation(request.auth.user.id, items, idempotencyKey);
  response.status(201).json({ order });
}

export async function getOrder(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const order = await getOrderForUser(request.auth.user.id, orderId);
  if (!order) {
    throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
  }
  response.status(200).json({ order });
}

export async function getOrders(request, response) {
  const orders = await listOrdersForUser(request.auth.user.id);
  response.status(200).json({ orders });
}

export async function createPayment(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const result = await createPaymentTransaction(request.auth.user.id, orderId);
  response.status(201).json(result);
}

export async function simulatePayment(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const { paymentMethod } = parseSimulatedPaymentMethod(request.body);
  const result = await simulatePaymentForUser(
    request.auth.user.id,
    orderId,
    paymentMethod,
  );
  response.status(200).json(result);
}

export async function getPaymentStatus(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const result = await getPaymentStatusForUser(request.auth.user.id, orderId);
  response.status(200).json(result);
}

export async function midtransWebhook(request, response) {
  const result = await handleMidtransNotification(request.body);
  response.status(200).json(result);
}

export async function refundOrder(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const { reason } = parseRefundRequest(request.body);
  const refund = await requestRefund(request.auth.user.id, orderId, reason);
  response.status(201).json({ refund });
}

export async function reviewRefund(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const refundId = parseRefundId(request.params.refundId);
  const { status } = parseRefundDecision(request.body);
  const refund = await reviewRefundRequest(
    request.auth.user.id,
    orderId,
    refundId,
    status,
  );
  response.status(200).json({ refund });
}
