import "dotenv/config";
import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createHash, randomUUID } from "node:crypto";
import { MAX_TICKETS_PER_ORDER } from "../../src/config/order-policy.js";

process.env.AUTH_RATE_LIMIT_MAX = "10";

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
    const createdOrderIds = [];
    let sessionCookie;

    t.after(async () => {
      for (const orderId of createdOrderIds) {
        const [reservations] = await pool.execute(
          "SELECT ticket_category_id, quantity, status FROM ticket_reservations WHERE order_id = ?",
          [orderId],
        );
        for (const reservation of reservations) {
          if (reservation.status === "ACTIVE" || reservation.status === "CONSUMED") {
            const column = reservation.status === "CONSUMED" ? "quantity_sold" : "quantity_reserved";
            await pool.execute(
              `UPDATE ticket_categories SET ${column} = GREATEST(0, ${column} - ?) WHERE id = ?`,
              [reservation.quantity, reservation.ticket_category_id],
            );
          }
        }
        await pool.execute(
          `DELETE FROM checkin_records
           WHERE ticket_id IN (
             SELECT id FROM tickets
             WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)
           )`,
          [orderId],
        );
        await pool.execute(
          "DELETE FROM tickets WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)",
          [orderId],
        );
        await pool.execute("DELETE FROM payments WHERE order_id = ?", [orderId]);
        await pool.execute("DELETE FROM refunds WHERE order_id = ?", [orderId]);
        await pool.execute("DELETE FROM ticket_reservations WHERE order_id = ?", [orderId]);
        await pool.execute("DELETE FROM order_items WHERE order_id = ?", [orderId]);
        await pool.execute("DELETE FROM orders WHERE id = ?", [orderId]);
      }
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

    const unauthenticatedOrders = await fetch(`${baseUrl}/orders`);
    assert.equal(unauthenticatedOrders.status, 401);

    const orderHistory = await fetch(`${baseUrl}/orders`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(orderHistory.status, 200);
    assert.deepEqual((await orderHistory.json()).orders, []);

    const forbiddenRefundReview = await fetch(`${baseUrl}/orders/1/refunds/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ status: "APPROVED" }),
    });
    assert.equal(forbiddenRefundReview.status, 403);

    const configuredLimit = 10;
    let rateLimited = false;
    for (let attempt = 0; attempt < configuredLimit + 2; attempt += 1) {
      const attemptResponse = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "wrong-password-123" }),
      });
      if (attemptResponse.status === 429) {
        rateLimited = true;
        assert.ok(Number(attemptResponse.headers.get("retry-after")) > 0);
        assert.equal((await attemptResponse.json()).code, "RATE_LIMITED");
        break;
      }
      assert.equal(attemptResponse.status, 401);
    }
    assert.equal(rateLimited, true);

    if (MAX_TICKETS_PER_ORDER < 50) {
      const overLimitItems = Array.from(
        { length: Math.ceil((MAX_TICKETS_PER_ORDER + 1) / 10) },
        (_, index) => ({
          ticketCategoryId: index + 1,
          quantity: Math.min(10, MAX_TICKETS_PER_ORDER + 1 - index * 10),
        }),
      );
      const invalidQuantityOrder = await fetch(`${baseUrl}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: sessionCookie },
        body: JSON.stringify({ items: overLimitItems }),
      });
      assert.equal(invalidQuantityOrder.status, 400);
      assert.equal((await invalidQuantityOrder.json()).code, "ORDER_LIMIT_EXCEEDED");
    }

    const forbiddenCheckIn = await fetch(`${baseUrl}/check-ins`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ token: "not-a-valid-ticket-token-value" }),
    });
    assert.equal(forbiddenCheckIn.status, 403);

    const eventsResponse = await fetch(`${baseUrl}/events?limit=100`);
    assert.equal(eventsResponse.status, 200);
    const eventList = await eventsResponse.json();
    assert.ok(Array.isArray(eventList.events));
    assert.equal(eventList.pagination.limit, 100);

    const rootEventsResponse = await fetch(`${baseUrl}/events/`);
    assert.equal(rootEventsResponse.status, 200);
    assert.ok(Array.isArray((await rootEventsResponse.json()).events));

    if (eventList.events.length > 0) {
      const event = eventList.events[0];
      const detailResponse = await fetch(`${baseUrl}/events/${encodeURIComponent(event.slug)}`);
      assert.equal(detailResponse.status, 200);
      assert.equal((await detailResponse.json()).event.slug, event.slug);

      const searchResponse = await fetch(
        `${baseUrl}/events?search=${encodeURIComponent(event.title)}&limit=100`,
      );
      assert.equal(searchResponse.status, 200);
      assert.ok((await searchResponse.json()).events.some((result) => result.slug === event.slug));

      const filterResponse = await fetch(
        `${baseUrl}/events?category=${encodeURIComponent(event.category)}&city=${encodeURIComponent(event.city)}&limit=100`,
      );
      assert.equal(filterResponse.status, 200);
      assert.ok((await filterResponse.json()).events.some((result) => result.slug === event.slug));

      const eventDate = new Date(event.starts_at).toISOString().slice(0, 10);
      const dateResponse = await fetch(
        `${baseUrl}/events?from=${eventDate}&to=${eventDate}&limit=100`,
      );
      assert.equal(dateResponse.status, 200);
      assert.ok((await dateResponse.json()).events.some((result) => result.slug === event.slug));

      if (event.starting_price !== null) {
        const priceResponse = await fetch(
          `${baseUrl}/events?minPrice=${encodeURIComponent(event.starting_price)}&maxPrice=${encodeURIComponent(event.starting_price)}&limit=100`,
        );
        assert.equal(priceResponse.status, 200);
        assert.ok((await priceResponse.json()).events.some((result) => result.slug === event.slug));
      }
    }

    const festivalResponse = await fetch(`${baseUrl}/events?category=Festival&limit=100`);
    assert.equal(festivalResponse.status, 200);
    const festivals = (await festivalResponse.json()).events;
    assert.ok(festivals.every((event) => event.category.toLocaleLowerCase("id-ID").includes("festival")));

    const priceSortResponse = await fetch(`${baseUrl}/events?sort=price-asc&limit=100`);
    assert.equal(priceSortResponse.status, 200);
    const priceSortedEvents = (await priceSortResponse.json()).events
      .filter((event) => event.starting_price !== null)
      .map((event) => Number(event.starting_price));
    assert.deepEqual(priceSortedEvents, [...priceSortedEvents].sort((left, right) => left - right));

    const archivedEventResponse = await fetch(
      `${baseUrl}/events/jakarta-jazz-nights-2026`,
    );
    if (archivedEventResponse.status === 200) {
      const archivedEvent = (await archivedEventResponse.json()).event;
      assert.ok(Date.parse(archivedEvent.ends_at) < Date.now());
      assert.deepEqual(archivedEvent.ticketCategories, []);
    } else {
      assert.equal(archivedEventResponse.status, 404);
    }

    if (
      process.env.MIDTRANS_SERVER_KEY?.trim() &&
      process.env.MIDTRANS_CLIENT_KEY?.trim() &&
      process.env.MIDTRANS_IS_PRODUCTION !== "true"
    ) {
      let purchasableCategory;
      for (const event of eventList.events) {
        const detailResponse = await fetch(`${baseUrl}/events/${encodeURIComponent(event.slug)}`);
        if (detailResponse.status !== 200) continue;
        const { event: detail } = await detailResponse.json();
        purchasableCategory = detail.ticketCategories.find(
          (category) => Number(category.available_quantity) > 0,
        );
        if (purchasableCategory) break;
      }

      if (purchasableCategory) {
        const idempotencyKey = randomUUID();
        const selectedItems = [{ ticketCategoryId: Number(purchasableCategory.id), quantity: 1 }];
        const orderRequest = () => fetch(`${baseUrl}/orders`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
            Cookie: sessionCookie,
          },
          body: JSON.stringify({ items: selectedItems }),
        });
        const firstOrderResponse = await orderRequest();
        assert.equal(firstOrderResponse.status, 201);
        const { order } = await firstOrderResponse.json();
        createdOrderIds.push(order.orderId);

        const repeatedOrderResponse = await orderRequest();
        assert.equal(repeatedOrderResponse.status, 201);
        assert.equal((await repeatedOrderResponse.json()).order.orderId, order.orderId);

        const changedRequest = await fetch(`${baseUrl}/orders`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
            Cookie: sessionCookie,
          },
          body: JSON.stringify({
            items: [{ ticketCategoryId: Number(purchasableCategory.id), quantity: 2 }],
          }),
        });
        assert.equal(changedRequest.status, 409);

        const [beforeRollback] = await pool.execute(
          "SELECT quantity_reserved FROM ticket_categories WHERE id = ?",
          [purchasableCategory.id],
        );
        const rollbackResponse = await fetch(`${baseUrl}/orders`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": randomUUID(),
            Cookie: sessionCookie,
          },
          body: JSON.stringify({
            items: [
              { ticketCategoryId: Number(purchasableCategory.id), quantity: 1 },
              { ticketCategoryId: Number.MAX_SAFE_INTEGER, quantity: 1 },
            ],
          }),
        });
        assert.equal(rollbackResponse.status, 404);
        const [afterRollback] = await pool.execute(
          "SELECT quantity_reserved FROM ticket_categories WHERE id = ?",
          [purchasableCategory.id],
        );
        assert.equal(afterRollback.quantity_reserved, beforeRollback.quantity_reserved);

        const [orderRows] = await pool.execute(
          "SELECT order_number, total, currency FROM orders WHERE id = ?",
          [order.orderId],
        );
        const paymentIdempotencyKey = `test-${order.orderNumber}`;
        await pool.execute(
          `INSERT INTO payments
             (order_id, provider, provider_reference, idempotency_key, status, amount, currency)
           VALUES (?, 'MIDTRANS', ?, ?, 'PENDING', ?, ?)`,
          [
            order.orderId,
            paymentIdempotencyKey,
            paymentIdempotencyKey,
            orderRows[0].total,
            orderRows[0].currency,
          ],
        );
        const notification = {
          order_id: orderRows[0].order_number,
          status_code: "200",
          gross_amount: String(orderRows[0].total),
          transaction_id: `test-${randomUUID()}`,
          transaction_status: "settlement",
          fraud_status: "accept",
        };
        notification.signature_key = createHash("sha512")
          .update(
            `${notification.order_id}${notification.status_code}${notification.gross_amount}${process.env.MIDTRANS_SERVER_KEY}`,
          )
          .digest("hex");

        for (let attempt = 0; attempt < 2; attempt += 1) {
          const webhookResponse = await fetch(`${baseUrl}/orders/payments/webhooks/midtrans`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(notification),
          });
          assert.equal(webhookResponse.status, 200);
        }
        const [ticketRows] = await pool.execute(
          `SELECT COUNT(*) AS count FROM tickets
           WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
          [order.orderId],
        );
        assert.equal(Number(ticketRows[0].count), 1);

        if (Number(purchasableCategory.available_quantity) >= 2) {
          const lateOrderResponse = await fetch(`${baseUrl}/orders`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": randomUUID(),
              Cookie: sessionCookie,
            },
            body: JSON.stringify({ items: selectedItems }),
          });
          assert.equal(lateOrderResponse.status, 201);
          const { order: lateOrder } = await lateOrderResponse.json();
          createdOrderIds.push(lateOrder.orderId);
          const [lateOrderRows] = await pool.execute(
            "SELECT order_number, total, currency FROM orders WHERE id = ?",
            [lateOrder.orderId],
          );
          await pool.execute(
            `INSERT INTO payments
               (order_id, provider, provider_reference, idempotency_key, status, amount, currency)
             VALUES (?, 'MIDTRANS', ?, ?, 'PENDING', ?, ?)`,
            [
              lateOrder.orderId,
              `test-${lateOrderRows[0].order_number}`,
              `test-${lateOrderRows[0].order_number}`,
              lateOrderRows[0].total,
              lateOrderRows[0].currency,
            ],
          );
          const [reservedBeforeExpiry] = await pool.execute(
            "SELECT quantity_reserved FROM ticket_categories WHERE id = ?",
            [purchasableCategory.id],
          );
          await pool.execute(
            `UPDATE ticket_reservations
             SET expires_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 SECOND)
             WHERE order_id = ? AND status = 'ACTIVE'`,
            [lateOrder.orderId],
          );
          const lateNotification = {
            order_id: lateOrderRows[0].order_number,
            status_code: "200",
            gross_amount: String(lateOrderRows[0].total),
            transaction_id: `test-${randomUUID()}`,
            transaction_status: "settlement",
            fraud_status: "accept",
          };
          lateNotification.signature_key = createHash("sha512")
            .update(
              `${lateNotification.order_id}${lateNotification.status_code}${lateNotification.gross_amount}${process.env.MIDTRANS_SERVER_KEY}`,
            )
            .digest("hex");

          for (let attempt = 0; attempt < 2; attempt += 1) {
            const lateWebhookResponse = await fetch(
              `${baseUrl}/orders/payments/webhooks/midtrans`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(lateNotification),
              },
            );
            assert.equal(lateWebhookResponse.status, 200);
            assert.equal((await lateWebhookResponse.json()).reconciliationRequired, true);
          }
          const [lateOrderState] = await pool.execute(
            `SELECT o.status AS orderStatus, p.status AS paymentStatus,
                    p.reconciliation_required AS reconciliationRequired,
                    r.status AS reservationStatus, tc.quantity_reserved AS quantityReserved
             FROM orders o
             JOIN payments p ON p.order_id = o.id
             JOIN ticket_reservations r ON r.order_id = o.id
             JOIN ticket_categories tc ON tc.id = r.ticket_category_id
             WHERE o.id = ?`,
            [lateOrder.orderId],
          );
          assert.equal(lateOrderState[0].orderStatus, "EXPIRED");
          assert.equal(lateOrderState[0].paymentStatus, "PAID");
          assert.equal(Number(lateOrderState[0].reconciliationRequired), 1);
          assert.equal(lateOrderState[0].reservationStatus, "EXPIRED");
          assert.equal(
            Number(lateOrderState[0].quantityReserved),
            Number(reservedBeforeExpiry[0].quantity_reserved) - 1,
          );
          const [lateTicketRows] = await pool.execute(
            `SELECT COUNT(*) AS count FROM tickets
             WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
            [lateOrder.orderId],
          );
          assert.equal(Number(lateTicketRows[0].count), 0);
        }
      }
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
