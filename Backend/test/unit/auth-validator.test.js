import assert from "node:assert/strict";
import test from "node:test";
import { parseLogin, parseRegistration, parseReservation } from "../../src/validators/auth-validator.js";
import { HttpError } from "../../src/utils/http-error.js";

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
