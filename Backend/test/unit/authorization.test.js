import assert from "node:assert/strict";
import test from "node:test";
import { requireRole } from "../../src/middleware/require-role.js";
import { requireTrustedOrigin } from "../../src/middleware/require-trusted-origin.js";
import { env } from "../../src/config/env.js";

test("role authorization denies a customer-only mismatch", async () => {
  let nextError;
  await requireRole("ADMIN")(
    { auth: { role: "CUSTOMER" } },
    {},
    (error) => {
      nextError = error;
    },
  );

  assert.equal(nextError.status, 403);
  assert.equal(nextError.code, "FORBIDDEN");
});

test("role authorization permits an assigned role", async () => {
  let nextCalled = false;
  requireRole("STAFF", "ADMIN")(
    { auth: { role: "STAFF" } },
    {},
    (error) => {
      assert.equal(error, undefined);
      nextCalled = true;
    },
  );

  assert.equal(nextCalled, true);
});

test("role authorization requires an explicit allow-list", () => {
  assert.throws(() => requireRole(), /at least one role/);
});

test("cookie-backed mutations reject foreign origins but allow same-origin and non-browser clients", () => {
  let nextError;
  requireTrustedOrigin(
    { get: () => "https://attacker.example" },
    {},
    (error) => { nextError = error; },
  );
  assert.equal(nextError.status, 403);
  assert.equal(nextError.code, "CORS_ORIGIN_DENIED");

  let accepted = false;
  requireTrustedOrigin(
    { get: () => env.frontendOrigin },
    {},
    (error) => { assert.equal(error, undefined); accepted = true; },
  );
  assert.equal(accepted, true);

  accepted = false;
  requireTrustedOrigin(
    { get: () => undefined },
    {},
    (error) => { assert.equal(error, undefined); accepted = true; },
  );
  assert.equal(accepted, true);
});
