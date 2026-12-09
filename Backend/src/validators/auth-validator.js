import { HttpError } from "../utils/http-error.js";
import { MAX_TICKETS_PER_ORDER } from "../config/order-policy.js";

function requireObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "A JSON object is required", "INVALID_REQUEST");
  }
  return value;
}

function parseEmail(value) {
  if (typeof value !== "string") {
    throw new HttpError(400, "A valid email address is required", "INVALID_EMAIL");
  }
  const email = value.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new HttpError(400, "A valid email address is required", "INVALID_EMAIL");
  }
  return email;
}

function parsePassword(value) {
  if (typeof value !== "string" || Buffer.byteLength(value, "utf8") < 8) {
    throw new HttpError(400, "Password must contain at least 8 characters", "INVALID_PASSWORD");
  }
  if (Buffer.byteLength(value, "utf8") > 72) {
    throw new HttpError(400, "Password must not exceed 72 UTF-8 bytes", "INVALID_PASSWORD");
  }
  return value;
}

export function parseRegistration(value) {
  const body = requireObject(value);
  if (typeof body.name !== "string") {
    throw new HttpError(400, "Name is required", "INVALID_NAME");
  }
  const name = body.name.trim();
  if (name.length < 1 || name.length > 120 || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new HttpError(400, "Name must be between 1 and 120 characters", "INVALID_NAME");
  }
  return {
    name,
    email: parseEmail(body.email),
    password: parsePassword(body.password),
  };
}

export function parseLogin(value) {
  const body = requireObject(value);
  return {
    email: parseEmail(body.email),
    password: parsePassword(body.password),
  };
}

export function parseReservation(value) {
  const body = requireObject(value);
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 5) {
    throw new HttpError(400, "Provide between 1 and 5 ticket categories", "INVALID_ITEMS");
  }

  const seen = new Set();
  const items = body.items.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new HttpError(400, "Each item must be an object", "INVALID_ITEMS");
    }
    const categoryId = Number(item.ticketCategoryId);
    const quantity = Number(item.quantity);
    if (!Number.isSafeInteger(categoryId) || categoryId < 1) {
      throw new HttpError(400, "Ticket category ID is invalid", "INVALID_CATEGORY");
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      throw new HttpError(400, "Quantity must be between 1 and 10", "INVALID_QUANTITY");
    }
    if (seen.has(categoryId)) {
      throw new HttpError(400, "Ticket category may only appear once", "DUPLICATE_CATEGORY");
    }
    seen.add(categoryId);
    return { ticketCategoryId: categoryId, quantity };
  });

  const totalQuantity = items.reduce((total, item) => total + item.quantity, 0);
  if (totalQuantity > MAX_TICKETS_PER_ORDER) {
    throw new HttpError(
      400,
      `Maksimal ${MAX_TICKETS_PER_ORDER} tiket per pesanan, termasuk gabungan semua kategori.`,
      "ORDER_LIMIT_EXCEEDED",
    );
  }

  return { items };
}

export function parseIdempotencyKey(value) {
  if (value === undefined || value === null || value === "") {
    throw new HttpError(400, "Idempotency key is required", "INVALID_IDEMPOTENCY_KEY");
  }
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(value)) {
    throw new HttpError(400, "Idempotency key is invalid", "INVALID_IDEMPOTENCY_KEY");
  }
  return value;
}

export function parseCheckIn(value) {
  const body = requireObject(value);
  if (
    typeof body.ticketCode === "string" &&
    /^SP-[a-f0-9]{14}$/i.test(body.ticketCode.trim())
  ) {
    return { identifier: body.ticketCode.trim().toUpperCase() };
  }
  if (typeof body.token === "string" && body.token.length >= 20 && body.token.length <= 200) {
    return { identifier: body.token };
  }
  throw new HttpError(400, "A valid ticket token is required", "INVALID_TICKET_TOKEN");
}

export function parseRefundRequest(value) {
  const body = requireObject(value);
  if (typeof body.reason !== "string") {
    throw new HttpError(400, "Refund reason is required", "INVALID_REFUND_REASON");
  }
  const reason = body.reason.trim();
  if (reason.length < 3 || reason.length > 1000) {
    throw new HttpError(400, "Refund reason must be between 3 and 1000 characters", "INVALID_REFUND_REASON");
  }
  return { reason };
}

export function parseRefundId(value) {
  if (typeof value !== "string" || !/^[1-9]\d{0,19}$/.test(value)) {
    throw new HttpError(400, "Refund ID is invalid", "INVALID_REFUND_ID");
  }
  return value;
}

export function parseRefundDecision(value) {
  const body = requireObject(value);
  if (!["APPROVED", "REJECTED", "COMPLETED"].includes(body.status)) {
    throw new HttpError(400, "Refund status is invalid", "INVALID_REFUND_STATUS");
  }
  return { status: body.status };
}

export function parseOrderId(value) {
  if (typeof value !== "string" || !/^[1-9]\d{0,19}$/.test(value)) {
    throw new HttpError(400, "Order ID is invalid", "INVALID_ORDER_ID");
  }
  return value;
}

const simulatedPaymentMethods = new Set([
  "BANK_TRANSFER_BCA",
  "BANK_TRANSFER_MANDIRI",
  "BANK_TRANSFER_BNI",
  "BANK_TRANSFER_BRI",
  "EWALLET_GOPAY",
  "EWALLET_OVO",
  "EWALLET_DANA",
  "EWALLET_SHOPEEPAY",
  "QRIS",
  "CARD",
]);

export function parseSimulatedPaymentMethod(value) {
  const body = requireObject(value);
  if (!simulatedPaymentMethods.has(body.paymentMethod)) {
    throw new HttpError(400, "Payment method is invalid", "INVALID_PAYMENT_METHOD");
  }
  return { paymentMethod: body.paymentMethod };
}
