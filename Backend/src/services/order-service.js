import { randomBytes, randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { pool } from "../config/database.js";
import { withTransaction } from "../config/transaction.js";
import { createOpaqueToken, hashToken } from "../utils/crypto.js";
import { HttpError } from "../utils/http-error.js";

function moneyToCents(value) {
  const [whole, fraction = ""] = String(value).split(".");
  const cents = Number(`${whole}${fraction.padEnd(2, "0").slice(0, 2)}`);
  if (!Number.isSafeInteger(cents)) {
    throw new Error("Price is outside the supported monetary range");
  }
  return cents;
}

function centsToDecimal(cents) {
  return (cents / 100).toFixed(2);
}

async function releaseExpiredReservations(connection) {
  const [expired] = await connection.execute(
    `SELECT id, order_id, ticket_category_id, quantity
     FROM ticket_reservations
     WHERE status = 'ACTIVE' AND expires_at <= UTC_TIMESTAMP(3)
     FOR UPDATE`,
  );

  for (const reservation of expired) {
    await connection.execute(
      `UPDATE ticket_categories
       SET quantity_reserved = quantity_reserved - ?
       WHERE id = ? AND quantity_reserved >= ?`,
      [reservation.quantity, reservation.ticket_category_id, reservation.quantity],
    );
    await connection.execute(
      "UPDATE ticket_reservations SET status = 'EXPIRED' WHERE id = ? AND status = 'ACTIVE'",
      [reservation.id],
    );
    await connection.execute(
      `UPDATE orders o
       SET o.status = 'EXPIRED'
       WHERE o.id = ? AND o.status = 'PENDING'
         AND NOT EXISTS (
           SELECT 1 FROM ticket_reservations active_reservations
           WHERE active_reservations.order_id = o.id AND active_reservations.status = 'ACTIVE'
         )`,
      [reservation.order_id],
    );
  }
}

export async function createReservation(userId, items) {
  return withTransaction(async (connection) => {
    await releaseExpiredReservations(connection);

    const expiresAt = new Date(Date.now() + env.reservationTtlMinutes * 60 * 1000);
    const lockedItems = [];
    let totalCents = 0;

    for (const item of items) {
      const [rows] = await connection.execute(
        `SELECT tc.id, tc.event_id, tc.name, tc.price, tc.quantity_total,
                tc.quantity_sold, tc.quantity_reserved, tc.max_per_order,
                e.status AS event_status, e.ends_at
         FROM ticket_categories tc
         JOIN events e ON e.id = tc.event_id
         WHERE tc.id = ? AND tc.is_active = 1
           AND e.status = 'PUBLISHED' AND e.ends_at >= UTC_TIMESTAMP(3)
           AND (tc.sales_start_at IS NULL OR tc.sales_start_at <= UTC_TIMESTAMP(3))
           AND (tc.sales_end_at IS NULL OR tc.sales_end_at >= UTC_TIMESTAMP(3))
         FOR UPDATE`,
        [item.ticketCategoryId],
      );
      const category = rows[0];
      if (!category) {
        throw new HttpError(404, "Ticket category is unavailable", "TICKET_CATEGORY_NOT_FOUND");
      }
      if (item.quantity > category.max_per_order) {
        throw new HttpError(400, `Maximum ${category.max_per_order} tickets per category`, "ORDER_LIMIT_EXCEEDED");
      }
      const available = category.quantity_total - category.quantity_sold - category.quantity_reserved;
      if (available < item.quantity) {
        throw new HttpError(409, "Not enough tickets are available", "INSUFFICIENT_INVENTORY");
      }
      const unitPriceCents = moneyToCents(category.price);
      totalCents += unitPriceCents * item.quantity;
      lockedItems.push({ ...item, category, unitPriceCents });
    }

    const orderNumber = randomUUID();
    const [orderResult] = await connection.execute(
      `INSERT INTO orders (user_id, order_number, status, subtotal, total, expires_at)
       VALUES (?, ?, 'PENDING', ?, ?, ?)`,
      [userId, orderNumber, centsToDecimal(totalCents), centsToDecimal(totalCents), expiresAt],
    );
    const orderId = orderResult.insertId;

    for (const item of lockedItems) {
      const [updateResult] = await connection.execute(
        `UPDATE ticket_categories
         SET quantity_reserved = quantity_reserved + ?
         WHERE id = ? AND quantity_total - quantity_sold - quantity_reserved >= ?`,
        [item.quantity, item.ticketCategoryId, item.quantity],
      );
      if (updateResult.affectedRows !== 1) {
        throw new HttpError(409, "Not enough tickets are available", "INSUFFICIENT_INVENTORY");
      }

      const lineTotal = item.unitPriceCents * item.quantity;
      await connection.execute(
        `INSERT INTO order_items (order_id, ticket_category_id, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?)`,
        [
          orderId,
          item.ticketCategoryId,
          item.quantity,
          centsToDecimal(item.unitPriceCents),
          centsToDecimal(lineTotal),
        ],
      );
      await connection.execute(
        `INSERT INTO ticket_reservations (order_id, ticket_category_id, quantity, expires_at)
         VALUES (?, ?, ?, ?)`,
        [orderId, item.ticketCategoryId, item.quantity, expiresAt],
      );
    }

    return {
      orderId,
      orderNumber,
      status: "PENDING",
      total: centsToDecimal(totalCents),
      expiresAt,
    };
  });
}

export async function simulatePayment(userId, orderId) {
  const result = await withTransaction(async (connection) => {
    const [orders] = await connection.execute(
      `SELECT id, order_number, status, total, currency,
              expires_at > UTC_TIMESTAMP(3) AS is_live
       FROM orders
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [orderId, userId],
    );
    const order = orders[0];
    if (!order) {
      throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status === "PAID") {
      const [tickets] = await connection.execute(
        "SELECT ticket_code AS ticketCode, status FROM tickets WHERE user_id = ? AND order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)",
        [userId, orderId],
      );
      return { alreadyPaid: true, order, tickets };
    }
    if (order.status !== "PENDING") {
      throw new HttpError(409, "Order cannot be paid in its current state", "ORDER_NOT_PAYABLE");
    }

    const [reservations] = await connection.execute(
      `SELECT r.id AS reservation_id, r.ticket_category_id, r.quantity, r.expires_at,
              oi.id AS order_item_id, tc.event_id
       FROM ticket_reservations r
       JOIN order_items oi
         ON oi.order_id = r.order_id AND oi.ticket_category_id = r.ticket_category_id
       JOIN ticket_categories tc ON tc.id = r.ticket_category_id
       WHERE r.order_id = ? AND r.status = 'ACTIVE'
       FOR UPDATE`,
      [orderId],
    );

    if (!order.is_live || reservations.length === 0 || reservations.some((row) => new Date(row.expires_at).getTime() <= Date.now())) {
      for (const reservation of reservations) {
        await connection.execute(
          `UPDATE ticket_categories
           SET quantity_reserved = quantity_reserved - ?
           WHERE id = ? AND quantity_reserved >= ?`,
          [reservation.quantity, reservation.ticket_category_id, reservation.quantity],
        );
        await connection.execute(
          "UPDATE ticket_reservations SET status = 'EXPIRED' WHERE id = ?",
          [reservation.reservation_id],
        );
      }
      await connection.execute("UPDATE orders SET status = 'EXPIRED' WHERE id = ?", [orderId]);
      return { expired: true };
    }

    const [paymentResult] = await connection.execute(
      `INSERT INTO payments
         (order_id, provider, provider_reference, idempotency_key, status, amount, currency, paid_at)
       VALUES (?, 'SIMULATED', ?, ?, 'SUCCEEDED', ?, ?, UTC_TIMESTAMP(3))`,
      [
        orderId,
        `SIM-${randomUUID()}`,
        `simulated-order-${orderId}`,
        order.total,
        order.currency,
      ],
    );

    const issuedTickets = [];
    for (const reservation of reservations) {
      const [inventoryResult] = await connection.execute(
        `UPDATE ticket_categories
         SET quantity_reserved = quantity_reserved - ?, quantity_sold = quantity_sold + ?
         WHERE id = ? AND quantity_reserved >= ?`,
        [
          reservation.quantity,
          reservation.quantity,
          reservation.ticket_category_id,
          reservation.quantity,
        ],
      );
      if (inventoryResult.affectedRows !== 1) {
        throw new HttpError(409, "Ticket reservation is no longer available", "RESERVATION_INVALID");
      }

      await connection.execute(
        "UPDATE ticket_reservations SET status = 'CONSUMED' WHERE id = ?",
        [reservation.reservation_id],
      );

      for (let index = 0; index < reservation.quantity; index += 1) {
        const qrToken = createOpaqueToken();
        const ticketCode = `SP-${randomBytes(7).toString("hex").toUpperCase()}`;
        await connection.execute(
          `INSERT INTO tickets
             (order_item_id, event_id, ticket_category_id, user_id, ticket_code, qr_token_hash)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            reservation.order_item_id,
            reservation.event_id,
            reservation.ticket_category_id,
            userId,
            ticketCode,
            hashToken(qrToken),
          ],
        );
        issuedTickets.push({ ticketCode, qrToken });
      }
    }

    await connection.execute("UPDATE orders SET status = 'PAID', expires_at = NULL WHERE id = ?", [orderId]);
    return {
      alreadyPaid: false,
      paymentId: paymentResult.insertId,
      order: { id: order.id, orderNumber: order.order_number, status: "PAID", total: order.total, currency: order.currency },
      tickets: issuedTickets,
    };
  });

  if (result.expired) {
    throw new HttpError(409, "The order reservation has expired", "RESERVATION_EXPIRED");
  }
  return result;
}

export async function getOrderForUser(userId, orderId) {
  const [orders] = await pool.execute(
    `SELECT id, order_number AS orderNumber, status, currency, subtotal, total, expires_at AS expiresAt, created_at AS createdAt
     FROM orders
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
    [orderId, userId],
  );
  if (orders.length === 0) {
    return null;
  }

  const order = orders[0];
  const [items] = await pool.execute(
    `SELECT oi.ticket_category_id AS ticketCategoryId, tc.name AS category,
            e.slug AS eventSlug, e.title AS eventTitle, oi.quantity, oi.unit_price AS unitPrice,
            oi.line_total AS lineTotal
     FROM order_items oi
     JOIN ticket_categories tc ON tc.id = oi.ticket_category_id
     JOIN events e ON e.id = tc.event_id
     WHERE oi.order_id = ?
     ORDER BY oi.id`,
    [orderId],
  );
  const [tickets] = await pool.execute(
    `SELECT t.ticket_code AS ticketCode, t.status, e.slug AS eventSlug, e.title AS eventTitle
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     WHERE t.order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)
     ORDER BY t.id`,
    [orderId],
  );
  return { ...order, items, tickets };
}

export async function requestRefund(userId, orderId, reason) {
  return withTransaction(async (connection) => {
    const [orders] = await connection.execute(
      "SELECT id, status, total FROM orders WHERE id = ? AND user_id = ? FOR UPDATE",
      [orderId, userId],
    );
    const order = orders[0];
    if (!order) {
      throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status !== "PAID") {
      throw new HttpError(409, "Only paid orders can be submitted for refund", "ORDER_NOT_REFUNDABLE");
    }

    const [existing] = await connection.execute(
      "SELECT id FROM refunds WHERE order_id = ? AND status IN ('REQUESTED', 'APPROVED') LIMIT 1 FOR UPDATE",
      [orderId],
    );
    if (existing.length > 0) {
      throw new HttpError(409, "A refund request already exists for this order", "REFUND_ALREADY_REQUESTED");
    }

    const [payments] = await connection.execute(
      "SELECT id FROM payments WHERE order_id = ? AND status = 'SUCCEEDED' ORDER BY id DESC LIMIT 1",
      [orderId],
    );
    const [result] = await connection.execute(
      `INSERT INTO refunds (order_id, payment_id, requested_by, amount, reason)
       VALUES (?, ?, ?, ?, ?)`,
      [orderId, payments[0]?.id ?? null, userId, order.total, reason],
    );
    return { refundId: result.insertId, status: "REQUESTED", amount: order.total };
  });
}

export async function checkInTicket(staffUserId, token) {
  return withTransaction(async (connection) => {
    const [tickets] = await connection.execute(
      `SELECT id, event_id, ticket_code, status
       FROM tickets
       WHERE qr_token_hash = ?
       FOR UPDATE`,
      [hashToken(token)],
    );
    const ticket = tickets[0];
    if (!ticket) {
      throw new HttpError(404, "Ticket was not found", "TICKET_NOT_FOUND");
    }
    if (ticket.status !== "ACTIVE") {
      throw new HttpError(409, "Ticket has already been used or is not active", "TICKET_NOT_ACTIVE");
    }

    const [assignments] = await connection.execute(
      `SELECT id FROM staff_event_assignments
       WHERE user_id = ? AND event_id = ? AND is_active = 1
       LIMIT 1 FOR UPDATE`,
      [staffUserId, ticket.event_id],
    );
    if (assignments.length === 0) {
      throw new HttpError(403, "Staff is not assigned to this event", "EVENT_ASSIGNMENT_REQUIRED");
    }

    const [updateResult] = await connection.execute(
      "UPDATE tickets SET status = 'CHECKED_IN' WHERE id = ? AND status = 'ACTIVE'",
      [ticket.id],
    );
    if (updateResult.affectedRows !== 1) {
      throw new HttpError(409, "Ticket has already been checked in", "TICKET_ALREADY_CHECKED_IN");
    }

    const [checkin] = await connection.execute(
      "INSERT INTO checkin_records (ticket_id, event_id, staff_assignment_id) VALUES (?, ?, ?)",
      [ticket.id, ticket.event_id, assignments[0].id],
    );
    return {
      checkInId: checkin.insertId,
      ticketCode: ticket.ticket_code,
      eventId: ticket.event_id,
      status: "CHECKED_IN",
    };
  });
}
