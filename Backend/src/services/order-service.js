import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import midtransClient from "midtrans-client";
import { env } from "../config/env.js";
import { pool } from "../config/database.js";
import { MAX_TICKETS_PER_ORDER } from "../config/order-policy.js";
import { withTransaction } from "../config/transaction.js";
import { createOpaqueToken, hashToken } from "../utils/crypto.js";
import { HttpError } from "../utils/http-error.js";
import { logger } from "../utils/logger.js";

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

export function validateCategoryOrder(item, category) {
  if (item.quantity > Number(category.max_per_order)) {
    throw new HttpError(
      400,
      `Maksimal ${category.max_per_order} tiket untuk kategori ini.`,
      "CATEGORY_ORDER_LIMIT_EXCEEDED",
    );
  }
  const available = Number(category.quantity_total) -
    Number(category.quantity_sold) -
    Number(category.quantity_reserved);
  if (available < item.quantity) {
    throw new HttpError(409, "Not enough tickets are available", "INSUFFICIENT_INVENTORY");
  }
}

async function releaseExpiredReservations(connection, orderId) {
  const orderFilter = orderId === undefined ? "" : "AND order_id = ?";
  const [expired] = await connection.execute(
    `SELECT id, order_id, ticket_category_id, quantity
     FROM ticket_reservations
     WHERE status = 'ACTIVE' AND expires_at <= UTC_TIMESTAMP(3) ${orderFilter}
     ORDER BY id
     FOR UPDATE`,
    orderId === undefined ? [] : [orderId],
  );

  for (const reservation of expired) {
    const [inventoryResult] = await connection.execute(
      `UPDATE ticket_categories
       SET quantity_reserved = quantity_reserved - ?
       WHERE id = ? AND quantity_reserved >= ?`,
      [reservation.quantity, reservation.ticket_category_id, reservation.quantity],
    );
    if (inventoryResult.affectedRows !== 1) {
      throw new HttpError(409, "Ticket reservation inventory is inconsistent", "RESERVATION_INVALID");
    }
    const [reservationResult] = await connection.execute(
      "UPDATE ticket_reservations SET status = 'EXPIRED' WHERE id = ? AND status = 'ACTIVE'",
      [reservation.id],
    );
    if (reservationResult.affectedRows !== 1) {
      throw new HttpError(409, "Ticket reservation state changed unexpectedly", "RESERVATION_INVALID");
    }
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

export async function createReservation(userId, items, idempotencyKey = null) {
  const orderedItems = [...items].sort(
    (left, right) => left.ticketCategoryId - right.ticketCategoryId,
  );
  const totalQuantity = orderedItems.reduce((total, item) => total + item.quantity, 0);
  if (totalQuantity > MAX_TICKETS_PER_ORDER) {
    throw new HttpError(
      400,
      `Maksimal ${MAX_TICKETS_PER_ORDER} tiket per pesanan, termasuk gabungan semua kategori.`,
      "ORDER_LIMIT_EXCEEDED",
    );
  }

  if ((!env.midtransServerKey || !env.midtransClientKey) && !env.devSimulatePayment) {
    logger.error("Order creation blocked because Midtrans credentials are unavailable", {
      serverKeyConfigured: Boolean(env.midtransServerKey),
      clientKeyConfigured: Boolean(env.midtransClientKey),
    });
    throw new HttpError(
      503,
      "Pembayaran sementara belum tersedia. Silakan coba kembali nanti.",
      "PAYMENT_GATEWAY_NOT_CONFIGURED",
    );
  }

  return withTransaction(async (connection) => {
    const requestHash = idempotencyKey
      ? createHash("sha256")
        .update(JSON.stringify(orderedItems))
        .digest("hex")
      : null;

    if (idempotencyKey) {
      const [existingOrders] = await connection.execute(
        `SELECT id, order_number AS orderNumber, status, total, expires_at AS expiresAt, request_hash AS requestHash
         FROM orders
         WHERE user_id = ? AND idempotency_key = ?
         LIMIT 1`,
        [userId, idempotencyKey],
      );
      if (existingOrders.length > 0) {
        const existing = existingOrders[0];
        if (existing.requestHash !== requestHash) {
          throw new HttpError(409, "Idempotency key was already used for a different order", "IDEMPOTENCY_KEY_CONFLICT");
        }
        return {
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          status: existing.status,
          total: existing.total,
          expiresAt: existing.expiresAt,
        };
      }
    }

    await releaseExpiredReservations(connection);

    const expiresAt = new Date(Date.now() + env.reservationTtlMinutes * 60 * 1000);
    const orderNumber = randomUUID();
    let orderId;

    if (idempotencyKey) {
      try {
        const [orderResult] = await connection.execute(
          `INSERT INTO orders
             (user_id, order_number, idempotency_key, request_hash, status, subtotal, total, expires_at)
           VALUES (?, ?, ?, ?, 'PENDING', 0, 0, ?)`,
          [userId, orderNumber, idempotencyKey, requestHash, expiresAt],
        );
        orderId = orderResult.insertId;
      } catch (error) {
        if (error?.code !== "ER_DUP_ENTRY") {
          throw error;
        }
        const [existingOrders] = await connection.execute(
          `SELECT id, order_number AS orderNumber, status, total, expires_at AS expiresAt, request_hash AS requestHash
           FROM orders
           WHERE user_id = ? AND idempotency_key = ?
           LIMIT 1
           FOR UPDATE`,
          [userId, idempotencyKey],
        );
        if (existingOrders.length === 0) {
          throw error;
        }
        const existing = existingOrders[0];
        if (existing.requestHash !== requestHash) {
          throw new HttpError(409, "Idempotency key was already used for a different order", "IDEMPOTENCY_KEY_CONFLICT");
        }
        return {
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          status: existing.status,
          total: existing.total,
          expiresAt: existing.expiresAt,
        };
      }
    }

    const lockedItems = [];
    let totalCents = 0;

    for (const item of orderedItems) {
      const [rows] = await connection.execute(
        `SELECT tc.id, tc.event_id, tc.name, tc.price, tc.quantity_total,
                tc.quantity_sold, tc.quantity_reserved, tc.max_per_order,
                tc.seating_type,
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
      validateCategoryOrder(item, category);
      const available = category.quantity_total - category.quantity_sold - category.quantity_reserved;
      if (category.seating_type === "NUMBERED") {
        const [seatCounts] = await connection.execute(
          `SELECT COUNT(*) AS available
           FROM event_seats
           WHERE ticket_category_id = ? AND assigned_ticket_id IS NULL`,
          [item.ticketCategoryId],
        );
        if (Number(seatCounts[0].available) < Number(category.quantity_total) - Number(category.quantity_sold)) {
          throw new HttpError(409, "Numbered seat inventory is not configured correctly", "SEAT_INVENTORY_UNAVAILABLE");
        }
      }
      const unitPriceCents = moneyToCents(category.price);
      totalCents += unitPriceCents * item.quantity;
      lockedItems.push({ ...item, category, unitPriceCents });
    }

    if (idempotencyKey) {
      await connection.execute(
        "UPDATE orders SET subtotal = ?, total = ? WHERE id = ?",
        [centsToDecimal(totalCents), centsToDecimal(totalCents), orderId],
      );
    } else {
      const [orderResult] = await connection.execute(
        `INSERT INTO orders (user_id, order_number, status, subtotal, total, expires_at)
         VALUES (?, ?, 'PENDING', ?, ?, ?)`,
        [userId, orderNumber, centsToDecimal(totalCents), centsToDecimal(totalCents), expiresAt],
      );
      orderId = orderResult.insertId;
    }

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

async function issuePaidTickets(connection, orderId, userId) {
  const [existing] = await connection.execute(
    `SELECT id FROM tickets
     WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)
     LIMIT 1`,
    [orderId],
  );
  if (existing.length > 0) {
    return [];
  }

  await connection.query("SAVEPOINT ticket_issuance");
  try {
    const [reservations] = await connection.execute(
      `SELECT r.id AS reservation_id, r.ticket_category_id, r.quantity,
              r.expires_at > UTC_TIMESTAMP(3) AS is_live,
              oi.id AS order_item_id, tc.event_id
       FROM ticket_reservations r
       JOIN order_items oi
         ON oi.order_id = r.order_id AND oi.ticket_category_id = r.ticket_category_id
       JOIN ticket_categories tc ON tc.id = r.ticket_category_id
       WHERE r.order_id = ? AND r.status = 'ACTIVE'
       ORDER BY r.ticket_category_id
       FOR UPDATE`,
      [orderId],
    );
    const [expected] = await connection.execute(
      `SELECT COUNT(*) AS item_count, COALESCE(SUM(quantity), 0) AS quantity
       FROM order_items WHERE order_id = ?`,
      [orderId],
    );
    const reservedQuantity = reservations.reduce((sum, item) => sum + Number(item.quantity), 0);
    if (
      reservations.length !== Number(expected[0].item_count) ||
      reservedQuantity !== Number(expected[0].quantity) ||
      reservations.some((item) => !item.is_live)
    ) {
      throw new HttpError(409, "The order reservation is no longer available", "RESERVATION_EXPIRED");
    }

    const plans = [];
    for (const reservation of reservations) {
      const [categories] = await connection.execute(
        "SELECT seating_type FROM ticket_categories WHERE id = ? FOR UPDATE",
        [reservation.ticket_category_id],
      );
      let seats = [];
      if (categories[0]?.seating_type === "NUMBERED") {
        [seats] = await connection.execute(
          `SELECT id
           FROM event_seats
           WHERE ticket_category_id = ? AND assigned_ticket_id IS NULL
           ORDER BY id
           LIMIT ? FOR UPDATE`,
          [reservation.ticket_category_id, reservation.quantity],
        );
        if (seats.length !== Number(reservation.quantity)) {
          throw new HttpError(409, "Numbered seat inventory is not available", "RESERVATION_INVALID");
        }
      }
      plans.push({ ...reservation, seats });
    }

    for (const reservation of plans) {
      const [inventoryResult] = await connection.execute(
        `UPDATE ticket_categories
         SET quantity_reserved = quantity_reserved - ?, quantity_sold = quantity_sold + ?
         WHERE id = ? AND quantity_reserved >= ?`,
        [reservation.quantity, reservation.quantity, reservation.ticket_category_id, reservation.quantity],
      );
      if (inventoryResult.affectedRows !== 1) {
        throw new HttpError(409, "Ticket reservation is no longer available", "RESERVATION_INVALID");
      }
      const [reservationResult] = await connection.execute(
        "UPDATE ticket_reservations SET status = 'CONSUMED' WHERE id = ? AND status = 'ACTIVE'",
        [reservation.reservation_id],
      );
      if (reservationResult.affectedRows !== 1) {
        throw new HttpError(409, "Ticket reservation state changed unexpectedly", "RESERVATION_INVALID");
      }

      for (let index = 0; index < Number(reservation.quantity); index += 1) {
        const qrToken = createOpaqueToken();
        const ticketCode = `SP-${randomBytes(7).toString("hex").toUpperCase()}`;
        const [ticketResult] = await connection.execute(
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
        const seat = reservation.seats[index];
        if (seat) {
          const [seatResult] = await connection.execute(
            `UPDATE event_seats
             SET assigned_ticket_id = ?
             WHERE id = ? AND assigned_ticket_id IS NULL`,
            [ticketResult.insertId, seat.id],
          );
          if (seatResult.affectedRows !== 1) {
            throw new HttpError(409, "Numbered seat was assigned concurrently", "RESERVATION_INVALID");
          }
        }
      }
    }
    await connection.query("RELEASE SAVEPOINT ticket_issuance");
    return reservations;
  } catch (error) {
    await connection.query("ROLLBACK TO SAVEPOINT ticket_issuance");
    await connection.query("RELEASE SAVEPOINT ticket_issuance");
    throw error;
  }
}

async function fulfillSuccessfulPayment(connection, {
  order,
  payment,
  providerTransactionId,
  providerStatus,
  paymentMethod,
  notificationPayload,
}) {
  if (order.status === "PAID" || payment.status === "PAID") {
    return {
      received: true,
      orderStatus: order.status,
      reconciliationRequired: Boolean(payment.reconciliationRequired),
    };
  }

  let reconciliationRequired = false;
  if (order.status !== "PENDING") {
    reconciliationRequired = true;
  } else {
    try {
      const issuedReservations = await issuePaidTickets(connection, order.id, order.user_id);
      reconciliationRequired = issuedReservations.length === 0;
    } catch (error) {
      if (
        error instanceof HttpError &&
        ["RESERVATION_EXPIRED", "RESERVATION_INVALID"].includes(error.code)
      ) {
        reconciliationRequired = true;
      } else {
        throw error;
      }
    }
  }

  let resultingOrderStatus = order.status;
  if (!reconciliationRequired) {
    await connection.execute(
      "UPDATE orders SET status = 'PAID', expires_at = NULL WHERE id = ?",
      [order.id],
    );
    resultingOrderStatus = "PAID";
  } else {
    logger.error("Paid payment requires manual reconciliation", {
      code: "LATE_PAYMENT_REQUIRES_RECONCILIATION",
      orderId: String(order.id),
    });
  }

  const payload = JSON.stringify(notificationPayload);
  await connection.execute(
    `UPDATE payments
     SET status = 'PAID', provider_transaction_id = ?, provider_status = ?,
         payment_method = ?, reconciliation_required = ?, paid_at = UTC_TIMESTAMP(3),
         notification_payload = ?
     WHERE id = ?`,
    [
      providerTransactionId,
      providerStatus,
      paymentMethod,
      reconciliationRequired,
      payload,
      payment.id,
    ],
  );
  await connection.execute(
    `INSERT INTO payment_status_history
       (payment_id, status, provider_status, provider_reference,
        provider_transaction_id, reconciliation_required, notification_payload)
     VALUES (?, 'PAID', ?, ?, ?, ?, ?)`,
    [
      payment.id,
      providerStatus,
      payment.providerReference,
      providerTransactionId,
      reconciliationRequired,
      payload,
    ],
  );
  return {
    received: true,
    orderStatus: resultingOrderStatus,
    reconciliationRequired,
  };
}

export async function simulatePaymentForUser(userId, orderId, paymentMethod) {
  if (!env.devSimulatePayment) {
    throw new HttpError(404, "Route not found", "ROUTE_NOT_FOUND");
  }

  return withTransaction(async (connection) => {
    const [ownedOrders] = await connection.execute(
      "SELECT id FROM orders WHERE id = ? AND user_id = ? LIMIT 1",
      [orderId, userId],
    );
    if (ownedOrders.length === 0) {
      throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
    }
    await releaseExpiredReservations(connection, orderId);
    const [orders] = await connection.execute(
      `SELECT id, user_id, order_number AS orderNumber, status, total, currency,
              expires_at > UTC_TIMESTAMP(3) AS isLive
       FROM orders WHERE id = ? AND user_id = ? FOR UPDATE`,
      [orderId, userId],
    );
    const order = orders[0];
    if (!order) {
      throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
    }
    if (order.status === "PAID") {
      return {
        received: true,
        alreadyPaid: true,
        orderStatus: order.status,
        reconciliationRequired: false,
      };
    }
    if (order.status !== "PENDING" || !order.isLive) {
      throw new HttpError(409, "Order cannot be paid in its current state", "ORDER_NOT_PAYABLE");
    }

    const [payments] = await connection.execute(
      `SELECT id, status, reconciliation_required AS reconciliationRequired,
              provider_reference AS providerReference,
              provider_transaction_id AS providerTransactionId
       FROM payments
       WHERE order_id = ? AND provider = 'DEV_SIMULATION'
       ORDER BY id DESC LIMIT 1 FOR UPDATE`,
      [order.id],
    );
    let payment = payments[0];
    if (!payment) {
      const providerReference = `dev-${order.orderNumber}`;
      const [insertResult] = await connection.execute(
        `INSERT INTO payments
           (order_id, provider, provider_reference, idempotency_key, status, amount, currency)
         VALUES (?, 'DEV_SIMULATION', ?, ?, 'PENDING', ?, ?)`,
        [
          order.id,
          providerReference,
          `dev-${order.orderNumber}`,
          order.total,
          order.currency,
        ],
      );
      payment = {
        id: insertResult.insertId,
        status: "PENDING",
        reconciliationRequired: false,
        providerReference,
        providerTransactionId: null,
      };
      await connection.execute(
        `INSERT INTO payment_status_history (payment_id, status, provider_reference)
         VALUES (?, 'PENDING', ?)`,
        [payment.id, providerReference],
      );
    }

    const providerTransactionId = `dev-${payment.id}`;
    return fulfillSuccessfulPayment(connection, {
      order: { ...order, user_id: userId },
      payment,
      providerTransactionId,
      providerStatus: "SIMULATED",
      paymentMethod,
      notificationPayload: {
        source: "DEV_SIMULATION",
        paymentMethod,
        simulatedAt: new Date().toISOString(),
      },
    });
  });
}

export async function createPaymentTransaction(userId, orderId) {
  if (!env.midtransServerKey || !env.midtransClientKey) {
    logger.error("Payment initialization blocked because Midtrans credentials are unavailable", {
      serverKeyConfigured: Boolean(env.midtransServerKey),
      clientKeyConfigured: Boolean(env.midtransClientKey),
    });
    throw new HttpError(
      503,
      "Pembayaran sementara belum tersedia. Silakan coba kembali nanti.",
      "PAYMENT_GATEWAY_NOT_CONFIGURED",
    );
  }

  return withTransaction(async (connection) => {
    await releaseExpiredReservations(connection);

    const [orders] = await connection.execute(
      `SELECT id, order_number, status, total, currency, user_id,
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
      const [existing] = await connection.execute(
        `SELECT payment_method, provider_status, redirect_url, qr_data, virtual_account,
                expires_at AS expiresAt, status,
                reconciliation_required AS reconciliationRequired
         FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1`,
        [orderId],
      );
      return { alreadyPaid: true, order, payment: existing[0] ?? null };
    }
    if (order.status !== "PENDING" || !order.is_live) {
      throw new HttpError(409, "Order cannot be paid in its current state", "ORDER_NOT_PAYABLE");
    }

    const [existingPayments] = await connection.execute(
      `SELECT id, redirect_url, expires_at
       FROM payments
       WHERE order_id = ? AND status = 'PENDING'
       ORDER BY id DESC LIMIT 1`,
      [orderId],
    );
    if (existingPayments.length > 0) {
      return {
        alreadyPaid: false,
        paymentId: existingPayments[0].id,
        order: {
          id: order.id,
          orderNumber: order.order_number,
          status: "PENDING",
          total: order.total,
          currency: order.currency,
          expiresAt: existingPayments[0].expires_at ?? order.expires_at,
        },
        payment: {
          provider: "MIDTRANS",
          status: "PENDING",
          redirectUrl: existingPayments[0].redirect_url,
          enabledMethods: env.midtransEnabledPayments,
        },
      };
    }

    const [users] = await connection.execute(
      "SELECT name, email FROM users WHERE id = ? LIMIT 1",
      [userId],
    );
    const [items] = await connection.execute(
      `SELECT oi.quantity, oi.unit_price, tc.name
       FROM order_items oi JOIN ticket_categories tc ON tc.id = oi.ticket_category_id
       WHERE oi.order_id = ?`,
      [orderId],
    );

    const snap = new midtransClient.Snap({
      isProduction: env.midtransIsProduction,
      serverKey: env.midtransServerKey,
      clientKey: env.midtransClientKey,
      merchantId: env.midtransMerchantId ?? undefined,
    });
    const grossAmount = Math.round(Number(order.total) * 100) / 100;
    let transaction;
    try {
      transaction = await snap.createTransaction({
        transaction_details: {
          order_id: order.order_number,
          gross_amount: Number(grossAmount.toFixed(2)),
        },
        customer_details: {
          first_name: users[0]?.name?.slice(0, 100) ?? "StagePass",
          email: users[0]?.email,
        },
        item_details: items.map((item) => ({
          id: String(item.name),
          price: Number(item.unit_price),
          quantity: item.quantity,
          name: item.name,
        })),
        enabled_payments: env.midtransEnabledPayments,
        expiry: {
          start_time: new Date().toISOString().replace("T", " ").replace("Z", " +0000"),
          unit: "minute",
          duration: env.reservationTtlMinutes,
        },
      });
    } catch (error) {
      const safeDetails = {
        name: typeof error?.name === "string" ? error.name : "ProviderError",
        code: typeof error?.code === "string" ? error.code : undefined,
        status: Number.isInteger(error?.httpStatusCode) ? error.httpStatusCode : undefined,
      };
      logger.error("Midtrans Snap transaction creation failed", safeDetails);
      throw new HttpError(
        503,
        "Pembayaran sementara belum tersedia. Silakan coba kembali nanti.",
        "PAYMENT_INITIALIZATION_FAILED",
      );
    }

    const providerReference = transaction.token ?? order.order_number;
    const [paymentResult] = await connection.execute(
      `INSERT INTO payments
         (order_id, provider, provider_reference, idempotency_key, status, amount, currency,
          redirect_url, expires_at)
       VALUES (?, 'MIDTRANS', ?, ?, 'PENDING', ?, ?, ?, ?)`,
      [
        orderId,
        providerReference,
        `midtrans-${order.order_number}`,
        order.total,
        order.currency,
        transaction.redirect_url,
        order.expires_at,
      ],
    );
    await connection.execute(
      `INSERT INTO payment_status_history
         (payment_id, status, provider_reference)
       VALUES (?, 'PENDING', ?)`,
      [paymentResult.insertId, providerReference],
    );
    return {
      paymentId: paymentResult.insertId,
      order: {
        id: order.id,
        orderNumber: order.order_number,
        status: "PENDING",
        total: order.total,
        currency: order.currency,
        expiresAt: order.expires_at,
      },
      payment: {
        provider: "MIDTRANS",
        status: "PENDING",
        redirectUrl: transaction.redirect_url,
        enabledMethods: env.midtransEnabledPayments,
      },
    };
  });
}

export async function getPaymentStatusForUser(userId, orderId) {
  const order = await getOrderForUser(userId, orderId);
  if (!order) {
    throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
  }
  const [payments] = await pool.execute(
    `SELECT id, status, payment_method AS paymentMethod, provider_status AS providerStatus,
            redirect_url AS redirectUrl, qr_data AS qrData,
            virtual_account AS virtualAccount, expires_at AS expiresAt, paid_at AS paidAt,
            reconciliation_required AS reconciliationRequired
     FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1`,
    [orderId],
  );
  const payment = payments[0];
  const simulateAvailable = env.devSimulatePayment && env.nodeEnv !== "production";
  return {
    order,
    payment: payment
      ? { ...payment, reconciliationRequired: Boolean(payment.reconciliationRequired) }
      : null,
    available: Boolean(env.midtransServerKey && env.midtransClientKey),
    simulateAvailable,
  };
}

export function verifyMidtransSignature(notification, serverKey) {
  const orderId = String(notification.order_id ?? "");
  const statusCode = String(notification.status_code ?? "");
  const grossAmount = String(notification.gross_amount ?? "");
  const signatureKey = String(notification.signature_key ?? "");
  const expectedSignature = createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");
  if (!/^[a-f0-9]{128}$/i.test(signatureKey)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(signatureKey, "hex"), Buffer.from(expectedSignature, "hex"));
}

export async function handleMidtransNotification(notification) {
  if (!env.midtransServerKey) {
    logger.error("Midtrans webhook rejected because payment verification is not configured");
    throw new HttpError(503, "Payment notification verification is unavailable", "PAYMENT_GATEWAY_NOT_CONFIGURED");
  }
  if (!notification || typeof notification !== "object" || Array.isArray(notification)) {
    throw new HttpError(400, "Payment notification is invalid", "INVALID_PAYMENT_NOTIFICATION");
  }
  if (!verifyMidtransSignature(notification, env.midtransServerKey)) {
    throw new HttpError(403, "Invalid Midtrans signature", "INVALID_PAYMENT_SIGNATURE");
  }
  const orderId = String(notification.order_id ?? "");
  const grossAmount = String(notification.gross_amount ?? "");
  const providerTransactionId = String(notification.transaction_id ?? "");
  if (!providerTransactionId || providerTransactionId.length > 180) {
    throw new HttpError(400, "Payment transaction ID is invalid", "INVALID_PROVIDER_TRANSACTION");
  }

  return withTransaction(async (connection) => {
    const [orderReferences] = await connection.execute(
      "SELECT id FROM orders WHERE order_number = ? LIMIT 1",
      [orderId],
    );
    if (orderReferences.length === 0) {
      throw new HttpError(404, "Order reference is invalid", "INVALID_ORDER_REFERENCE");
    }
    await releaseExpiredReservations(connection, orderReferences[0].id);

    const [orders] = await connection.execute(
      `SELECT id, user_id, order_number, status, total, currency
       FROM orders WHERE order_number = ? FOR UPDATE`,
      [orderId],
    );
    const order = orders[0];
    if (!order) {
      throw new HttpError(404, "Order reference is invalid", "INVALID_ORDER_REFERENCE");
    }
    if (Math.round(Number(order.total) * 100) !== Math.round(Number(grossAmount) * 100)) {
      throw new HttpError(400, "Payment amount does not match the order", "PAYMENT_AMOUNT_MISMATCH");
    }

    const [payments] = await connection.execute(
      `SELECT id, status, reconciliation_required AS reconciliationRequired,
              provider_reference AS providerReference,
              provider_transaction_id AS providerTransactionId
       FROM payments
       WHERE order_id = ? AND provider = 'MIDTRANS'
       ORDER BY id DESC LIMIT 1 FOR UPDATE`,
      [order.id],
    );
    if (payments.length === 0) {
      throw new HttpError(404, "Payment transaction was not found", "PAYMENT_NOT_FOUND");
    }
    const payment = payments[0];
    if (payment.providerTransactionId && payment.providerTransactionId !== providerTransactionId) {
      throw new HttpError(409, "Payment transaction ID does not match", "PROVIDER_TRANSACTION_MISMATCH");
    }
    if (order.status === "PAID" || payment.status === "PAID") {
      return {
        received: true,
        orderStatus: order.status,
        reconciliationRequired: Boolean(payment.reconciliationRequired),
      };
    }
    const transactionStatus = String(notification.transaction_status ?? "").toLowerCase();
    const fraudStatus = String(notification.fraud_status ?? "").toLowerCase();
    let paymentStatus = "PENDING";
    let paid = false;

    if (transactionStatus === "capture" && (fraudStatus === "" || fraudStatus === "accept")) paid = true;
    if (transactionStatus === "settlement") paid = true;
    if (paid) {
      return fulfillSuccessfulPayment(connection, {
        order,
        payment,
        providerTransactionId,
        providerStatus: notification.transaction_status ?? null,
        paymentMethod: notification.payment_type ?? null,
        notificationPayload: notification,
      });
    }
    if (transactionStatus === "deny") paymentStatus = "FAILED";
    if (transactionStatus === "cancel") paymentStatus = "CANCELLED";
    if (transactionStatus === "expire") paymentStatus = "EXPIRED";

    let resultingOrderStatus = order.status;
    if (paymentStatus === "EXPIRED" || paymentStatus === "FAILED" || paymentStatus === "CANCELLED") {
      await connection.execute(
        `UPDATE ticket_categories tc
         JOIN ticket_reservations r ON r.ticket_category_id = tc.id
         SET tc.quantity_reserved = tc.quantity_reserved - r.quantity
         WHERE r.order_id = ? AND r.status = 'ACTIVE' AND tc.quantity_reserved >= r.quantity`,
        [order.id],
      );
      await connection.execute(
        "UPDATE ticket_reservations SET status = 'EXPIRED' WHERE order_id = ? AND status = 'ACTIVE'",
        [order.id],
      );
      resultingOrderStatus = paymentStatus === "EXPIRED" ? "EXPIRED" : "CANCELLED";
      await connection.execute(
        "UPDATE orders SET status = ? WHERE id = ? AND status = 'PENDING'",
        [resultingOrderStatus, order.id],
      );
    }

    await connection.execute(
      `UPDATE payments
       SET status = ?, provider_transaction_id = ?, provider_status = ?, payment_method = ?,
           reconciliation_required = ?,
           paid_at = CASE WHEN ? THEN UTC_TIMESTAMP(3) ELSE paid_at END,
           notification_payload = ?
       WHERE id = ?`,
      [
        paymentStatus,
        providerTransactionId,
        notification.transaction_status ?? null,
        notification.payment_type ?? null,
        false,
        JSON.stringify(notification),
        payment.id,
      ],
    );
    await connection.execute(
      `INSERT INTO payment_status_history
         (payment_id, status, provider_status, provider_reference,
          provider_transaction_id, reconciliation_required, notification_payload)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        payment.id,
        paymentStatus,
        notification.transaction_status ?? null,
        payment.providerReference,
        providerTransactionId,
        false,
        JSON.stringify(notification),
      ],
    );
    return {
      received: true,
      orderStatus: resultingOrderStatus,
      reconciliationRequired: false,
    };
  });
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
            e.slug AS eventSlug, e.title AS eventTitle, e.category AS eventCategory,
            e.starts_at AS startsAt, v.name AS venue, v.city,
            oi.quantity, oi.unit_price AS unitPrice, oi.line_total AS lineTotal
     FROM order_items oi
     JOIN ticket_categories tc ON tc.id = oi.ticket_category_id
     JOIN events e ON e.id = tc.event_id
     JOIN venues v ON v.id = e.venue_id
     WHERE oi.order_id = ?
     ORDER BY oi.id`,
    [orderId],
  );
  const [tickets] = await pool.execute(
    `SELECT t.ticket_category_id AS ticketCategoryId, tc.name AS category,
            tc.seating_type AS seatingType,
            s.block_name AS seatBlock, s.row_label AS seatRow,
            s.seat_number AS seatNumber, s.seat_label AS seatLabel,
            t.ticket_code AS ticketCode, t.status, e.slug AS eventSlug, e.title AS eventTitle
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     JOIN ticket_categories tc ON tc.id = t.ticket_category_id
     LEFT JOIN event_seats s ON s.assigned_ticket_id = t.id
     WHERE t.order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)
     ORDER BY t.id`,
    [orderId],
  );
  return { ...order, items, tickets };
}

export async function listOrdersForUser(userId) {
  const [orders] = await pool.execute(
    `SELECT id, order_number AS orderNumber, status, currency, subtotal, total,
            expires_at AS expiresAt, created_at AS createdAt
     FROM orders
     WHERE user_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    [userId],
  );
  if (orders.length === 0) {
    return [];
  }

  const orderIds = orders.map((order) => order.id);
  const placeholders = orderIds.map(() => "?").join(", ");
  const [items] = await pool.execute(
    `SELECT oi.order_id AS orderId, oi.ticket_category_id AS ticketCategoryId,
            tc.name AS category, e.slug AS eventSlug, e.title AS eventTitle,
            e.category AS eventCategory, e.starts_at AS startsAt,
            v.name AS venue, v.city,
            oi.quantity, oi.unit_price AS unitPrice, oi.line_total AS lineTotal
     FROM order_items oi
     JOIN ticket_categories tc ON tc.id = oi.ticket_category_id
     JOIN events e ON e.id = tc.event_id
     JOIN venues v ON v.id = e.venue_id
     WHERE oi.order_id IN (${placeholders})
     ORDER BY oi.order_id DESC, oi.id`,
    orderIds,
  );
  const [tickets] = await pool.execute(
    `SELECT oi.order_id AS orderId, t.ticket_category_id AS ticketCategoryId,
            tc.name AS category, tc.seating_type AS seatingType,
            s.block_name AS seatBlock, s.row_label AS seatRow,
            s.seat_number AS seatNumber, s.seat_label AS seatLabel,
            t.ticket_code AS ticketCode, t.status,
            e.slug AS eventSlug, e.title AS eventTitle
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     JOIN ticket_categories tc ON tc.id = t.ticket_category_id
     LEFT JOIN event_seats s ON s.assigned_ticket_id = t.id
     JOIN order_items oi ON oi.id = t.order_item_id
     WHERE oi.order_id IN (${placeholders})
     ORDER BY oi.order_id DESC, t.id`,
    orderIds,
  );

  const itemsByOrder = new Map();
  for (const item of items) {
    const key = String(item.orderId);
    const orderItems = itemsByOrder.get(key) ?? [];
    orderItems.push(item);
    itemsByOrder.set(key, orderItems);
  }
  const ticketsByOrder = new Map();
  for (const ticket of tickets) {
    const key = String(ticket.orderId);
    const orderTickets = ticketsByOrder.get(key) ?? [];
    orderTickets.push(ticket);
    ticketsByOrder.set(key, orderTickets);
  }

  return orders.map((order) => ({
    ...order,
    items: itemsByOrder.get(String(order.id)) ?? [],
    tickets: ticketsByOrder.get(String(order.id)) ?? [],
  }));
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
      "SELECT id FROM payments WHERE order_id = ? AND status IN ('PAID', 'SUCCEEDED') ORDER BY id DESC LIMIT 1",
      [orderId],
    );
    const [result] = await connection.execute(
      `INSERT INTO refunds (order_id, payment_id, requested_by, amount, reason)
       VALUES (?, ?, ?, ?, ?)`,
      [orderId, payments[0]?.id ?? null, userId, order.total, reason],
    );
    await connection.execute(
      "INSERT INTO refund_status_history (refund_id, status, changed_by) VALUES (?, 'REQUESTED', ?)",
      [result.insertId, userId],
    );
    return { refundId: result.insertId, status: "REQUESTED", amount: order.total };
  });
}

export function assertRefundTransition(currentStatus, nextStatus) {
  const allowedTransitions = {
    REQUESTED: ["APPROVED", "REJECTED"],
    APPROVED: ["COMPLETED"],
  };
  if (!allowedTransitions[currentStatus]?.includes(nextStatus)) {
    throw new HttpError(409, "Refund cannot move to the requested status", "INVALID_REFUND_TRANSITION");
  }
}

export async function reviewRefundRequest(adminUserId, orderId, refundId, nextStatus) {
  return withTransaction(async (connection) => {
    const [refundRows] = await connection.execute(
      `SELECT r.id, r.status, r.amount, r.payment_id AS paymentId,
              o.status AS orderStatus
       FROM refunds r
       JOIN orders o ON o.id = r.order_id
       WHERE r.id = ? AND r.order_id = ?
       FOR UPDATE`,
      [refundId, orderId],
    );
    const refund = refundRows[0];
    if (!refund) {
      throw new HttpError(404, "Refund request not found", "REFUND_NOT_FOUND");
    }
    assertRefundTransition(refund.status, nextStatus);

    await connection.execute(
      `UPDATE refunds
       SET status = ?, processed_by = ?,
           processed_at = CASE WHEN ? IN ('REJECTED', 'COMPLETED') THEN UTC_TIMESTAMP(3) ELSE NULL END
       WHERE id = ?`,
      [nextStatus, adminUserId, nextStatus, refundId],
    );
    await connection.execute(
      "INSERT INTO refund_status_history (refund_id, status, changed_by) VALUES (?, ?, ?)",
      [refundId, nextStatus, adminUserId],
    );

    if (nextStatus === "APPROVED") {
      if (refund.orderStatus !== "PAID") {
        throw new HttpError(409, "Only paid orders can be refunded", "ORDER_NOT_REFUNDABLE");
      }
      const [checkedInTickets] = await connection.execute(
        `SELECT COUNT(*) AS count
         FROM tickets t
         JOIN order_items oi ON oi.id = t.order_item_id
         WHERE oi.order_id = ? AND t.status = 'CHECKED_IN'`,
        [orderId],
      );
      if (Number(checkedInTickets[0].count) > 0) {
        throw new HttpError(409, "A checked-in ticket cannot be refunded", "TICKET_ALREADY_CHECKED_IN");
      }
      const [orderItems] = await connection.execute(
        "SELECT COUNT(*) AS count FROM order_items WHERE order_id = ?",
        [orderId],
      );
      const [inventoryResult] = await connection.execute(
        `UPDATE ticket_categories tc
         JOIN order_items oi ON oi.ticket_category_id = tc.id
         SET tc.quantity_sold = tc.quantity_sold - oi.quantity
         WHERE oi.order_id = ? AND tc.quantity_sold >= oi.quantity`,
        [orderId],
      );
      if (inventoryResult.affectedRows !== Number(orderItems[0].count)) {
        throw new HttpError(409, "Ticket inventory is inconsistent", "REFUND_INVENTORY_INVALID");
      }
      await connection.execute(
        `UPDATE event_seats s
         JOIN tickets t ON t.id = s.assigned_ticket_id
         JOIN order_items oi ON oi.id = t.order_item_id
         SET s.assigned_ticket_id = NULL
         WHERE oi.order_id = ? AND t.status = 'ACTIVE'`,
        [orderId],
      );
      await connection.execute(
        `UPDATE tickets SET status = 'VOID'
         WHERE status = 'ACTIVE'
           AND order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
        [orderId],
      );
    }

    if (nextStatus === "COMPLETED") {
      if (refund.orderStatus !== "PAID") {
        throw new HttpError(409, "Only paid orders can complete a refund", "ORDER_NOT_REFUNDABLE");
      }
      await connection.execute(
        "UPDATE orders SET status = 'REFUNDED' WHERE id = ? AND status = 'PAID'",
        [orderId],
      );
      await connection.execute(
        `UPDATE tickets SET status = 'REFUNDED'
         WHERE status IN ('ACTIVE', 'VOID')
           AND order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)`,
        [orderId],
      );
      if (refund.paymentId !== null) {
        const [payments] = await connection.execute(
          `SELECT id, status, provider_reference AS providerReference,
                  provider_transaction_id AS providerTransactionId
           FROM payments WHERE id = ? FOR UPDATE`,
          [refund.paymentId],
        );
        const payment = payments[0];
        await connection.execute(
          "UPDATE payments SET status = 'REFUNDED' WHERE id = ? AND status IN ('PAID', 'SUCCEEDED')",
          [refund.paymentId],
        );
        if (payment && ["PAID", "SUCCEEDED"].includes(payment.status)) {
          await connection.execute(
            `INSERT INTO payment_status_history
               (payment_id, status, provider_status, provider_reference, provider_transaction_id)
             VALUES (?, 'REFUNDED', 'manual_refund_completed', ?, ?)`,
            [payment.id, payment.providerReference, payment.providerTransactionId],
          );
        }
      }
    }

    return { refundId, status: nextStatus, amount: refund.amount };
  });
}

export async function checkInTicket(staffUserId, identifier, role = "STAFF") {
  const rawIdentifier = String(identifier);
  const ticketCode = /^SP-[a-f0-9]{14}$/i.test(rawIdentifier)
    ? rawIdentifier.toUpperCase()
    : "";
  return withTransaction(async (connection) => {
    const [tickets] = await connection.execute(
      `SELECT id, event_id, ticket_code, status
       FROM tickets
       WHERE ticket_code = ? OR qr_token_hash = ?
       FOR UPDATE`,
      [ticketCode, hashToken(rawIdentifier)],
    );
    const ticket = tickets[0];
    if (!ticket) {
      throw new HttpError(404, "Ticket was not found", "TICKET_NOT_FOUND");
    }

    const [detailsRows] = await connection.execute(
      `SELECT t.ticket_code AS ticketCode, t.status, o.status AS orderStatus,
              e.id AS eventId, e.title AS eventName, e.slug AS eventSlug,
              tc.name AS category, tc.seating_type AS seatingType,
              u.name AS ownerName,
              s.block_name AS seatBlock, s.row_label AS seatRow,
              s.seat_number AS seatNumber, s.seat_label AS seatLabel,
              ci.checked_in_at AS checkedInAt, checker.name AS checkedInBy
       FROM tickets t
       JOIN order_items oi ON oi.id = t.order_item_id
       JOIN orders o ON o.id = oi.order_id
       JOIN events e ON e.id = t.event_id
       JOIN ticket_categories tc ON tc.id = t.ticket_category_id
       JOIN users u ON u.id = t.user_id
       LEFT JOIN event_seats s ON s.assigned_ticket_id = t.id
       LEFT JOIN checkin_records ci ON ci.ticket_id = t.id
       LEFT JOIN users checker ON checker.id = ci.checked_in_by
       WHERE t.id = ?
       LIMIT 1`,
      [ticket.id],
    );
    const details = detailsRows[0];
    const [assignments] = role === "ADMIN"
      ? [[]]
      : await connection.execute(
        `SELECT id FROM staff_event_assignments
         WHERE user_id = ? AND event_id = ? AND is_active = 1
         LIMIT 1 FOR UPDATE`,
        [staffUserId, ticket.event_id],
      );
    if (role !== "ADMIN") {
      if (assignments.length === 0) {
        throw new HttpError(403, "Staff is not assigned to this event", "EVENT_ASSIGNMENT_REQUIRED");
      }
    }

    if (ticket.status === "CHECKED_IN") {
      return {
        ticketCode: details.ticketCode,
        eventId: details.eventId,
        eventName: details.eventName,
        eventSlug: details.eventSlug,
        category: details.category,
        ownerName: details.ownerName,
        seatingType: details.seatingType,
        seat: details.seatLabel
          ? {
            block: details.seatBlock,
            row: details.seatRow,
            number: details.seatNumber,
            label: details.seatLabel,
          }
          : null,
        status: "ALREADY_USED",
        checkedInAt: details.checkedInAt,
        checkedInBy: details.checkedInBy,
      };
    }
    if (ticket.status !== "ACTIVE" || details.orderStatus !== "PAID") {
      return {
        ticketCode: details.ticketCode,
        eventId: details.eventId,
        eventName: details.eventName,
        eventSlug: details.eventSlug,
        category: details.category,
        ownerName: details.ownerName,
        seatingType: details.seatingType,
        seat: details.seatLabel
          ? {
            block: details.seatBlock,
            row: details.seatRow,
            number: details.seatNumber,
            label: details.seatLabel,
          }
          : null,
        status: "INVALID",
        checkedInAt: details.checkedInAt,
        checkedInBy: details.checkedInBy,
      };
    }

    const [updateResult] = await connection.execute(
      "UPDATE tickets SET status = 'CHECKED_IN' WHERE id = ? AND status = 'ACTIVE'",
      [ticket.id],
    );
    if (updateResult.affectedRows !== 1) {
      throw new HttpError(409, "Ticket has already been checked in", "TICKET_ALREADY_CHECKED_IN");
    }

    const [checkin] = await connection.execute(
      `INSERT INTO checkin_records
         (ticket_id, event_id, staff_assignment_id, checked_in_by)
       VALUES (?, ?, ?, ?)`,
      [ticket.id, ticket.event_id, assignments[0]?.id ?? null, staffUserId],
    );
    const [checkinRows] = await connection.execute(
      `SELECT ci.checked_in_at AS checkedInAt, u.name AS checkedInBy
       FROM checkin_records ci
       JOIN users u ON u.id = ci.checked_in_by
       WHERE ci.id = ?`,
      [checkin.insertId],
    );
    return {
      checkInId: checkin.insertId,
      ticketCode: ticket.ticket_code,
      eventId: details.eventId,
      eventName: details.eventName,
      eventSlug: details.eventSlug,
      category: details.category,
      ownerName: details.ownerName,
      seatingType: details.seatingType,
      seat: details.seatLabel
        ? {
          block: details.seatBlock,
          row: details.seatRow,
          number: details.seatNumber,
          label: details.seatLabel,
        }
        : null,
      status: "VALID",
      checkedInAt: checkinRows[0].checkedInAt,
      checkedInBy: checkinRows[0].checkedInBy,
    };
  });
}
