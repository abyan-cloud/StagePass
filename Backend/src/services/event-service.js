import { pool } from "../config/database.js";

function buildEventFilters(filters) {
  const clauses = ["e.status = 'PUBLISHED'", "e.ends_at >= UTC_TIMESTAMP(3)"];
  const values = [];

  if (filters.search) {
    const pattern = `%${filters.search}%`;
    clauses.push("(e.title LIKE ? OR e.description LIKE ? OR e.category LIKE ? OR v.name LIKE ? OR v.city LIKE ?)");
    values.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (filters.category) {
    clauses.push("e.category = ?");
    values.push(filters.category);
  }
  if (filters.city) {
    clauses.push("v.city = ?");
    values.push(filters.city);
  }

  return { where: clauses.join(" AND "), values };
}

export async function listEvents(filters) {
  const { where, values } = buildEventFilters(filters);
  const [rows] = await pool.execute(
    `SELECT e.id, e.slug, e.title, e.description, e.category, e.starts_at, e.ends_at,
            v.name AS venue, v.city, v.address,
            inventory.starting_price, COALESCE(inventory.available_tickets, 0) AS available_tickets
     FROM events e
     JOIN venues v ON v.id = e.venue_id
     LEFT JOIN (
       SELECT event_id, MIN(price) AS starting_price,
              SUM(quantity_total - quantity_sold - quantity_reserved) AS available_tickets
       FROM ticket_categories
       WHERE is_active = 1
       GROUP BY event_id
     ) inventory ON inventory.event_id = e.id
     WHERE ${where}
     ORDER BY e.starts_at ASC
     LIMIT ? OFFSET ?`,
    [...values, filters.limit, filters.offset],
  );

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM events e
     JOIN venues v ON v.id = e.venue_id
     WHERE ${where}`,
    values,
  );

  return {
    events: rows,
    pagination: {
      limit: filters.limit,
      offset: filters.offset,
      total: countRows[0].total,
    },
  };
}

export async function getEventDetail(slug) {
  const [eventRows] = await pool.execute(
    `SELECT e.id, e.slug, e.title, e.description, e.category, e.starts_at, e.ends_at,
            e.sales_start_at, e.sales_end_at, v.name AS venue, v.city, v.address
     FROM events e
     JOIN venues v ON v.id = e.venue_id
     WHERE e.slug = ? AND e.status = 'PUBLISHED' AND e.ends_at >= UTC_TIMESTAMP(3)
     LIMIT 1`,
    [slug],
  );

  if (eventRows.length === 0) {
    return null;
  }

  const event = eventRows[0];
  const [ticketCategories] = await pool.execute(
    `SELECT id, name, description, price, quantity_total,
            GREATEST(0, quantity_total - quantity_sold - quantity_reserved) AS available_quantity,
            max_per_order, sales_start_at, sales_end_at
     FROM ticket_categories
     WHERE event_id = ? AND is_active = 1
     ORDER BY price ASC, id ASC`,
    [event.id],
  );

  return { ...event, ticketCategories };
}
