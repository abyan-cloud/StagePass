import assert from "node:assert/strict";
import test from "node:test";
import { requireRole } from "../../src/middleware/require-role.js";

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
