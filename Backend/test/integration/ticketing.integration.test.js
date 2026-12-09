import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomUUID } from "node:crypto";

process.env.MIDTRANS_SERVER_KEY = "stagepass-ticketing-integration-server-key";
process.env.MIDTRANS_CLIENT_KEY = "stagepass-ticketing-integration-client-key";
process.env.MIDTRANS_IS_PRODUCTION = "false";
process.env.DEV_SIMULATE_PAYMENT = "true";

const isDedicatedTestDatabase =
  process.env.STAGEPASS_TEST_DATABASE === "1" &&
  process.env.MYSQL_DATABASE?.endsWith("_test") &&
  process.env.MYSQL_HOST &&
  process.env.MYSQL_USER;

test(
  "numbered ticket allocation, refunds, and staff check-in are atomic and idempotent",
  { skip: isDedicatedTestDatabase ? false : "Set STAGEPASS_TEST_DATABASE=1 and use a *_test database" },
  async (t) => {
    const [{ pool }, orderService] = await Promise.all([
      import("../../src/config/database.js"),
      import("../../src/services/order-service.js"),
    ]);
    const fixtureKey = randomUUID();
    const emails = {
      customer: `ticket-customer-${fixtureKey}@example.test`,
      admin: `ticket-admin-${fixtureKey}@example.test`,
      staff: `ticket-staff-${fixtureKey}@example.test`,
      otherStaff: `ticket-other-staff-${fixtureKey}@example.test`,
    };
    const orderIds = [];
    let eventId;
    let secondEventId;
    let categoryId;
    let venueId;
    const userIds = {};

    t.after(async () => {
      if (orderIds.length > 0) {
        const placeholders = orderIds.map(() => "?").join(",");
        await pool.execute(
          `UPDATE event_seats
           SET assigned_ticket_id = NULL
           WHERE assigned_ticket_id IN (
             SELECT t.id FROM tickets t
             JOIN order_items oi ON oi.id = t.order_item_id
             WHERE oi.order_id IN (${placeholders})
           )`,
          orderIds,
        );
        await pool.execute(
          `DELETE FROM checkin_records
           WHERE ticket_id IN (
             SELECT t.id FROM tickets t
             JOIN order_items oi ON oi.id = t.order_item_id
             WHERE oi.order_id IN (${placeholders})
           )`,
          orderIds,
        );
        await pool.execute(
          `DELETE FROM tickets
           WHERE order_item_id IN (
             SELECT id FROM order_items WHERE order_id IN (${placeholders})
           )`,
          orderIds,
        );
        await pool.execute(`DELETE FROM refunds WHERE order_id IN (${placeholders})`, orderIds);
        await pool.execute(`DELETE FROM payments WHERE order_id IN (${placeholders})`, orderIds);
        await pool.execute(`DELETE FROM ticket_reservations WHERE order_id IN (${placeholders})`, orderIds);
        await pool.execute(`DELETE FROM order_items WHERE order_id IN (${placeholders})`, orderIds);
        await pool.execute(`DELETE FROM orders WHERE id IN (${placeholders})`, orderIds);
      }
      if (eventId) {
        await pool.execute("DELETE FROM staff_event_assignments WHERE event_id IN (?, ?)", [
          eventId,
          secondEventId ?? eventId,
        ]);
        if (categoryId) await pool.execute("DELETE FROM ticket_categories WHERE id = ?", [categoryId]);
        await pool.execute("DELETE FROM events WHERE id IN (?, ?)", [
          eventId,
          secondEventId ?? eventId,
        ]);
      }
      if (venueId) await pool.execute("DELETE FROM venues WHERE id = ?", [venueId]);
      await pool.execute("DELETE FROM users WHERE email IN (?, ?, ?, ?)", Object.values(emails));
      await pool.end();
    });

    const [roles] = await pool.execute(
      "SELECT id, role_code AS roleCode FROM roles WHERE role_code IN ('CUSTOMER', 'STAFF', 'ADMIN')",
    );
    const roleIds = new Map(roles.map((role) => [role.roleCode, role.id]));
    for (const [key, roleCode] of [
      ["customer", "CUSTOMER"],
      ["admin", "ADMIN"],
      ["staff", "STAFF"],
      ["otherStaff", "STAFF"],
    ]) {
      const [userResult] = await pool.execute(
        "INSERT INTO users (role_id, name, email, password_hash) VALUES (?, ?, ?, ?)",
        [roleIds.get(roleCode), `Test ${key}`, emails[key], "integration-only-password-hash"],
      );
      userIds[key] = userResult.insertId;
    }

    const [venueResult] = await pool.execute(
      "INSERT INTO venues (name, city, address) VALUES (?, 'Jakarta', 'Test venue')",
      [`Ticketing test venue ${fixtureKey}`],
    );
    venueId = venueResult.insertId;
    const [eventResult] = await pool.execute(
      `INSERT INTO events
         (venue_id, slug, title, description, category, status, starts_at, ends_at)
       VALUES (?, ?, 'Ticketing test event', 'Test fixture', 'Test', 'PUBLISHED',
               DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 1 DAY),
               DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 2 DAY))`,
      [venueId, `ticketing-test-${fixtureKey}`],
    );
    eventId = eventResult.insertId;
    const [secondEventResult] = await pool.execute(
      `INSERT INTO events
         (venue_id, slug, title, description, category, status, starts_at, ends_at)
       VALUES (?, ?, 'Other test event', 'Test fixture', 'Test', 'PUBLISHED',
               DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 1 DAY),
               DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 2 DAY))`,
      [venueId, `ticketing-other-${fixtureKey}`],
    );
    secondEventId = secondEventResult.insertId;
    const [categoryResult] = await pool.execute(
      `INSERT INTO ticket_categories
         (event_id, name, description, price, quantity_total, max_per_order, seating_type)
       VALUES (?, 'Reserved', 'Numbered test seats', 1000, 4, 4, 'NUMBERED')`,
      [eventId],
    );
    categoryId = categoryResult.insertId;
    for (let number = 1; number <= 4; number += 1) {
      const seatNumber = String(number).padStart(2, "0");
      await pool.execute(
        `INSERT INTO event_seats
           (event_id, ticket_category_id, block_name, row_label, seat_number, seat_label)
         VALUES (?, ?, 'A', '01', ?, ?)`,
        [eventId, categoryId, seatNumber, `A-R01-S${seatNumber}`],
      );
    }
    await pool.execute(
      `INSERT INTO staff_event_assignments (user_id, event_id, assigned_by)
       VALUES (?, ?, ?)`,
      [userIds.staff, eventId, userIds.admin],
    );
    await pool.execute(
      `INSERT INTO staff_event_assignments (user_id, event_id, assigned_by)
       VALUES (?, ?, ?)`,
      [userIds.otherStaff, secondEventId, userIds.admin],
    );

    async function reserve(quantity) {
      const reservation = await orderService.createReservation(
        userIds.customer,
        [{ ticketCategoryId: categoryId, quantity }],
        randomUUID(),
      );
      orderIds.push(reservation.orderId);
      return reservation;
    }

    async function createPendingPayment(reservation) {
      const [rows] = await pool.execute(
        "SELECT order_number AS orderNumber, total, currency FROM orders WHERE id = ?",
        [reservation.orderId],
      );
      const [result] = await pool.execute(
        `INSERT INTO payments
           (order_id, provider, provider_reference, idempotency_key, status, amount, currency)
         VALUES (?, 'MIDTRANS', ?, ?, 'PENDING', ?, ?)`,
        [
          reservation.orderId,
          `test-${rows[0].orderNumber}`,
          `test-${rows[0].orderNumber}`,
          rows[0].total,
          rows[0].currency,
        ],
      );
      return { paymentId: result.insertId, ...rows[0] };
    }

    function signedNotification(payment, transactionStatus = "settlement") {
      const notification = {
        order_id: payment.orderNumber,
        status_code: "200",
        gross_amount: String(payment.total),
        transaction_id: `test-${randomUUID()}`,
        transaction_status: transactionStatus,
        fraud_status: "accept",
      };
      notification.signature_key = createHash("sha512")
        .update(
          `${notification.order_id}${notification.status_code}${notification.gross_amount}${process.env.MIDTRANS_SERVER_KEY}`,
        )
        .digest("hex");
      return notification;
    }

    const firstReservation = await reserve(2);
    const secondReservation = await reserve(1);
    const firstPayment = await createPendingPayment(firstReservation);
    const secondPayment = await createPendingPayment(secondReservation);

    await Promise.all([
      orderService.handleMidtransNotification(signedNotification(firstPayment)),
      orderService.handleMidtransNotification(signedNotification(secondPayment)),
    ]);

    const [paidTickets] = await pool.execute(
      `SELECT t.id, t.ticket_code AS ticketCode, t.status, s.id AS seatId,
              s.seat_label AS seatLabel
       FROM tickets t
       JOIN order_items oi ON oi.id = t.order_item_id
       LEFT JOIN event_seats s ON s.assigned_ticket_id = t.id
       WHERE oi.order_id IN (?, ?) ORDER BY t.id`,
      [firstReservation.orderId, secondReservation.orderId],
    );
    assert.equal(paidTickets.length, 3);
    assert.ok(paidTickets.every((ticket) => ticket.seatId !== null));
    assert.equal(new Set(paidTickets.map((ticket) => ticket.seatId)).size, 3);
    assert.equal(new Set(paidTickets.map((ticket) => ticket.seatLabel)).size, 3);

    await orderService.handleMidtransNotification(signedNotification(firstPayment));
    const [duplicateCount] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM tickets
       WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
      [firstReservation.orderId],
    );
    assert.equal(Number(duplicateCount[0].count), 2);

    const staffTicketCode = paidTickets[0].ticketCode;
    await assert.rejects(
      orderService.checkInTicket(userIds.otherStaff, staffTicketCode, "STAFF"),
      (error) => error.code === "EVENT_ASSIGNMENT_REQUIRED",
    );
    await pool.execute(
      `INSERT INTO staff_event_assignments (user_id, event_id, assigned_by)
       VALUES (?, ?, ?)`,
      [userIds.otherStaff, eventId, userIds.admin],
    );
    const simultaneousCheckIns = await Promise.all([
      orderService.checkInTicket(userIds.staff, staffTicketCode, "STAFF"),
      orderService.checkInTicket(userIds.otherStaff, staffTicketCode, "STAFF"),
    ]);
    const firstCheckIn = simultaneousCheckIns.find((result) => result.status === "VALID");
    assert.ok(firstCheckIn);
    assert.equal(firstCheckIn.status, "VALID");
    assert.equal(firstCheckIn.eventName, "Ticketing test event");
    assert.equal(firstCheckIn.category, "Reserved");
    assert.equal(firstCheckIn.ownerName, "Test customer");
    assert.ok(firstCheckIn.seat?.label);
    const repeatedCheckIn = simultaneousCheckIns.find((result) => result.status === "ALREADY_USED");
    assert.ok(repeatedCheckIn);
    assert.equal(repeatedCheckIn.status, "ALREADY_USED");
    assert.ok(repeatedCheckIn.checkedInAt);
    await assert.rejects(
      orderService.checkInTicket(userIds.staff, "SP-00000000000000", "STAFF"),
      (error) => error.code === "TICKET_NOT_FOUND",
    );

    const adminTicketCode = paidTickets[1].ticketCode;
    const adminCheckIn = await orderService.checkInTicket(
      userIds.admin,
      adminTicketCode,
      "ADMIN",
    );
    assert.equal(adminCheckIn.status, "VALID");

    const refundReservation = secondReservation;
    const refundTicketCode = paidTickets[2].ticketCode;
    const refund = await orderService.requestRefund(
      userIds.customer,
      refundReservation.orderId,
      "Integration test refund",
    );
    await orderService.reviewRefundRequest(
      userIds.admin,
      refundReservation.orderId,
      refund.refundId,
      "APPROVED",
    );
    const [releasedSeatRows] = await pool.execute(
      `SELECT COUNT(*) AS assigned
       FROM event_seats
       WHERE ticket_category_id = ? AND assigned_ticket_id IS NOT NULL`,
      [categoryId],
    );
    assert.equal(Number(releasedSeatRows[0].assigned), 2);
    const [voidTicketRows] = await pool.execute(
      "SELECT status FROM tickets WHERE ticket_code = ?",
      [refundTicketCode],
    );
    assert.equal(voidTicketRows[0].status, "VOID");
    const invalidatedRefundTicket = await orderService.checkInTicket(
      userIds.staff,
      refundTicketCode,
      "STAFF",
    );
    assert.equal(invalidatedRefundTicket.status, "INVALID");
    await orderService.reviewRefundRequest(
      userIds.admin,
      refundReservation.orderId,
      refund.refundId,
      "COMPLETED",
    );

    const simulatedReservation = await reserve(1);
    await assert.rejects(
      orderService.simulatePaymentForUser(
        userIds.staff,
        simulatedReservation.orderId,
        "BANK_TRANSFER_BCA",
      ),
      (error) => error.code === "ORDER_NOT_FOUND",
    );
    const simulatedPayment = await orderService.simulatePaymentForUser(
      userIds.customer,
      simulatedReservation.orderId,
      "BANK_TRANSFER_BCA",
    );
    assert.equal(simulatedPayment.orderStatus, "PAID");
    const repeatedSimulation = await orderService.simulatePaymentForUser(
      userIds.customer,
      simulatedReservation.orderId,
      "BANK_TRANSFER_BCA",
    );
    assert.equal(repeatedSimulation.alreadyPaid, true);
    const [savedSimulationPayment] = await pool.execute(
      `SELECT provider, payment_method AS paymentMethod
       FROM payments WHERE order_id = ? AND provider = 'DEV_SIMULATION'`,
      [simulatedReservation.orderId],
    );
    assert.equal(savedSimulationPayment[0].provider, "DEV_SIMULATION");
    assert.equal(savedSimulationPayment[0].paymentMethod, "BANK_TRANSFER_BCA");
    const simulatedOrder = await orderService.getOrderForUser(
      userIds.customer,
      simulatedReservation.orderId,
    );
    assert.equal(simulatedOrder.tickets.length, 1);
    assert.ok(simulatedOrder.tickets[0].seatLabel);

    const expiredReservation = await reserve(1);
    const expiredPayment = await createPendingPayment(expiredReservation);
    await pool.execute(
      `UPDATE ticket_reservations
       SET expires_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 SECOND)
       WHERE order_id = ? AND status = 'ACTIVE'`,
      [expiredReservation.orderId],
    );
    const latePayment = await orderService.handleMidtransNotification(
      signedNotification(expiredPayment),
    );
    assert.equal(latePayment.reconciliationRequired, true);
    const [expiredState] = await pool.execute(
      `SELECT o.status AS orderStatus, r.status AS reservationStatus,
              tc.quantity_reserved AS quantityReserved
       FROM orders o
       JOIN ticket_reservations r ON r.order_id = o.id
       JOIN ticket_categories tc ON tc.id = r.ticket_category_id
       WHERE o.id = ?`,
      [expiredReservation.orderId],
    );
    assert.equal(expiredState[0].orderStatus, "EXPIRED");
    assert.equal(expiredState[0].reservationStatus, "EXPIRED");
    assert.equal(Number(expiredState[0].quantityReserved), 0);
    const [expiredTickets] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM tickets
       WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
      [expiredReservation.orderId],
    );
    assert.equal(Number(expiredTickets[0].count), 0);
  },
);
