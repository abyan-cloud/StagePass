import assert from "node:assert/strict";
import test from "node:test";
import {
  parseIdempotencyKey,
  parseCheckIn,
  parseLogin,
  parseRegistration,
  parseReservation,
  parseSimulatedPaymentMethod,
} from "../../src/validators/auth-validator.js";
import { MAX_TICKETS_PER_ORDER } from "../../src/config/order-policy.js";
import { HttpError } from "../../src/utils/http-error.js";

function reservationItems(quantity) {
  return Array.from({ length: Math.ceil(quantity / 10) }, (_, index) => ({
    ticketCategoryId: index + 1,
    quantity: Math.min(10, quantity - index * 10),
  }));
}

test("registration normalizes email and ignores any requested role", () => {
  const parsed = parseRegistration({
    name: "  Nabila Putri  ",
    email: "Nabila@Example.COM",
    password: "password-aman",
    role: "ADMIN",
  });

  assert.deepEqual(parsed, {
    name: "Nabila Putri",
    email: "nabila@example.com",
    password: "password-aman",
  });
  assert.equal("role" in parsed, false);
});

test("registration rejects invalid email and oversized bcrypt input", () => {
  assert.throws(
    () => parseRegistration({ name: "Nabila", email: "bad-address", password: "password-aman" }),
    (error) => error instanceof HttpError && error.status === 400,
  );
  assert.throws(
    () => parseRegistration({ name: "Nabila", email: "nabila@example.com", password: "é".repeat(37) }),
    (error) => error instanceof HttpError && error.code === "INVALID_PASSWORD",
  );
});

test("login validates payload and reservation parser rejects duplicate categories", () => {
  assert.deepEqual(
    parseLogin({ email: "user@example.com", password: "password-aman" }),
    { email: "user@example.com", password: "password-aman" },
  );
  assert.throws(
    () => parseReservation({ items: [{ ticketCategoryId: 2, quantity: 1 }, { ticketCategoryId: 2, quantity: 2 }] }),
    (error) => error instanceof HttpError && error.code === "DUPLICATE_CATEGORY",
  );
});

test("reservation parser enforces the configured order total across categories", () => {
  const allowed = parseReservation({
    items: reservationItems(MAX_TICKETS_PER_ORDER),
  });
  assert.equal(
    allowed.items.reduce((total, item) => total + item.quantity, 0),
    MAX_TICKETS_PER_ORDER,
  );

  if (MAX_TICKETS_PER_ORDER < 50) {
    assert.throws(
      () => parseReservation({ items: reservationItems(MAX_TICKETS_PER_ORDER + 1) }),
      (error) => error instanceof HttpError && error.code === "ORDER_LIMIT_EXCEEDED",
    );
  }
});

test("order idempotency keys are required and strictly validated", () => {
  assert.equal(parseIdempotencyKey("123e4567-e89b-12d3-a456-426614174000"), "123e4567-e89b-12d3-a456-426614174000");
  assert.throws(
    () => parseIdempotencyKey(undefined),
    (error) => error instanceof HttpError && error.code === "INVALID_IDEMPOTENCY_KEY",
  );
  assert.throws(
    () => parseIdempotencyKey("short"),
    (error) => error instanceof HttpError && error.code === "INVALID_IDEMPOTENCY_KEY",
  );
  assert.throws(
    () => parseIdempotencyKey("not valid key! 123456"),
    (error) => error instanceof HttpError && error.code === "INVALID_IDEMPOTENCY_KEY",
  );
});

test("local payment method accepts known choices and rejects unknown values", () => {
  assert.deepEqual(
    parseSimulatedPaymentMethod({ paymentMethod: "BANK_TRANSFER_BCA" }),
    { paymentMethod: "BANK_TRANSFER_BCA" },
  );
  assert.throws(
    () => parseSimulatedPaymentMethod({ paymentMethod: "MIDTRANS" }),
    (error) => error instanceof HttpError && error.code === "INVALID_PAYMENT_METHOD",
  );
});

test("check-in accepts ticket codes and legacy opaque tokens, and rejects malformed scans", () => {
  assert.deepEqual(parseCheckIn({ ticketCode: "sp-8bb39055c4ab46" }), {
    identifier: "SP-8BB39055C4AB46",
  });
  assert.deepEqual(parseCheckIn({ token: "opaque-token-value-that-is-long-enough" }), {
    identifier: "opaque-token-value-that-is-long-enough",
  });
  assert.throws(
    () => parseCheckIn({ ticketCode: "SP-short" }),
    (error) => error instanceof HttpError && error.code === "INVALID_TICKET_TOKEN",
  );
});
