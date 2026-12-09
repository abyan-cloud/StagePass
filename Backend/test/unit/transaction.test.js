import assert from "node:assert/strict";
import test from "node:test";
import { withTransaction } from "../../src/config/transaction.js";

function createFakePool(calls) {
  return {
    async getConnection() {
      return {
        async beginTransaction() { calls.push("begin"); },
        async commit() { calls.push("commit"); },
        async rollback() { calls.push("rollback"); },
        release() { calls.push("release"); },
      };
    },
  };
}

test("database transaction commits work and always releases the connection", async () => {
  const calls = [];
  const result = await withTransaction(
    async () => {
      calls.push("work");
      return "committed";
    },
    createFakePool(calls),
  );

  assert.equal(result, "committed");
  assert.deepEqual(calls, ["begin", "work", "commit", "release"]);
});

test("database transaction rolls back failed work and always releases the connection", async () => {
  const calls = [];
  const failure = new Error("transaction failed");

  await assert.rejects(
    withTransaction(
      async () => {
        calls.push("work");
        throw failure;
      },
      createFakePool(calls),
    ),
    failure,
  );

  assert.deepEqual(calls, ["begin", "work", "rollback", "release"]);
});
