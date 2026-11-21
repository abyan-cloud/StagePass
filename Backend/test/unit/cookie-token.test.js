import assert from "node:assert/strict";
import test from "node:test";
import { readCookie } from "../../src/utils/cookies.js";
import { createOpaqueToken, hashToken } from "../../src/utils/crypto.js";

test("session cookie parsing returns the exact opaque token", () => {
  const token = "random_token-value-12345678901234567890";
  assert.equal(
    readCookie({ headers: { cookie: `other=1; stagepass.sid=${token}; theme=cream` } }, "stagepass.sid"),
    token,
  );
  assert.equal(readCookie({ headers: {} }, "stagepass.sid"), undefined);
});

test("opaque tokens are random and stored tokens can be one-way hashed", () => {
  const first = createOpaqueToken();
  const second = createOpaqueToken();
  assert.notEqual(first, second);
  assert.notEqual(first, hashToken(first));
  assert.equal(hashToken(first).length, 64);
});
