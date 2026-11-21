import { createReservation, getOrderForUser, requestRefund, simulatePayment } from "../services/order-service.js";
import { parseOrderId, parseRefundRequest, parseReservation } from "../validators/auth-validator.js";
import { HttpError } from "../utils/http-error.js";

export async function createOrder(request, response) {
  const { items } = parseReservation(request.body);
  const order = await createReservation(request.auth.user.id, items);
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

export async function payOrder(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const result = await simulatePayment(request.auth.user.id, orderId);
  response.status(200).json(result);
}

export async function refundOrder(request, response) {
  const orderId = parseOrderId(request.params.orderId);
  const { reason } = parseRefundRequest(request.body);
  const refund = await requestRefund(request.auth.user.id, orderId, reason);
  response.status(201).json({ refund });
}
