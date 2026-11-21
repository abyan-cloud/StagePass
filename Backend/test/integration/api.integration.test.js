import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { randomUUID } from "node:crypto";

const isDedicatedTestDatabase =
  process.env.STAGEPASS_TEST_DATABASE === "1" &&
  process.env.MYSQL_DATABASE?.endsWith("_test") &&
  process.env.MYSQL_HOST &&
  process.env.MYSQL_USER;

test(
  "MySQL-backed auth, role, event, and unique-constraint flows",
  { skip: isDedicatedTestDatabase ? false : "Set STAGEPASS_TEST_DATABASE=1 and use a *_test database" },
  async (t) => {
    const [{ app }, { pool }] = await Promise.all([
      import("../../src/app.js"),
      import("../../src/config/database.js"),
    ]);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}/api`;
    const email = `stagepass-test-${randomUUID()}@example.test`;
    const password = "test-password-secure";
    let sessionCookie;

    t.after(async () => {
      await pool.execute("DELETE FROM users WHERE email = ?", [email]);
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await pool.end();
    });

    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok", database: "connected" });

    const registration = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "StagePass Test", email, password, role: "ADMIN" }),
    });
    assert.equal(registration.status, 201);
    const registrationBody = await registration.json();
    assert.equal(registrationBody.user.role, "CUSTOMER");
    const registrationCookie = registration.headers.get("set-cookie");
    assert.match(registrationCookie, /HttpOnly/i);
    assert.match(registrationCookie, /SameSite=Lax/i);
    sessionCookie = registrationCookie.split(";")[0];

    const duplicateRegistration = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "StagePass Test", email, password }),
    });
    assert.equal(duplicateRegistration.status, 409);

    const invalidLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "wrong-password" }),
    });
    assert.equal(invalidLogin.status, 401);

    const login = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 200);
    sessionCookie = login.headers.get("set-cookie").split(";")[0];

    const currentUser = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(currentUser.status, 200);
    assert.equal((await currentUser.json()).user.role, "CUSTOMER");

    const forbiddenCheckIn = await fetch(`${baseUrl}/check-ins`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ token: "not-a-valid-ticket-token-value" }),
    });
    assert.equal(forbiddenCheckIn.status, 403);

    for (const path of ["/events", "/events/"]) {
      const eventsResponse = await fetch(`${baseUrl}${path}`);
      assert.equal(eventsResponse.status, 200);
      assert.ok(Array.isArray((await eventsResponse.json()).events));
    }

    const logout = await fetch(`${baseUrl}/auth/logout`, {
      method: "POST",
      headers: { Cookie: sessionCookie },
    });
    assert.equal(logout.status, 204);
    const afterLogout = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(afterLogout.status, 401);
  },
);
