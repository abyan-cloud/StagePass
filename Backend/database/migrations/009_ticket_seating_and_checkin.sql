ALTER TABLE ticket_categories
  ADD COLUMN seating_type ENUM('NUMBERED', 'STANDING') NOT NULL DEFAULT 'STANDING'
  AFTER max_per_order;

UPDATE ticket_categories
SET seating_type = 'NUMBERED'
WHERE LOWER(description) LIKE '%tempat duduk%';

CREATE TABLE event_seats (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id BIGINT UNSIGNED NOT NULL,
  ticket_category_id BIGINT UNSIGNED NOT NULL,
  block_name VARCHAR(80) NOT NULL,
  row_label VARCHAR(20) NOT NULL,
  seat_number VARCHAR(20) NOT NULL,
  seat_label VARCHAR(180) NOT NULL,
  assigned_ticket_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY event_seats_event_label_unique (event_id, seat_label),
  UNIQUE KEY event_seats_category_position_unique
    (ticket_category_id, block_name, row_label, seat_number),
  UNIQUE KEY event_seats_ticket_unique (assigned_ticket_id),
  KEY event_seats_category_available_idx (ticket_category_id, assigned_ticket_id, id),
  CONSTRAINT event_seats_event_fk FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT event_seats_category_fk FOREIGN KEY (ticket_category_id)
    REFERENCES ticket_categories (id) ON DELETE CASCADE,
  CONSTRAINT event_seats_ticket_fk FOREIGN KEY (assigned_ticket_id)
    REFERENCES tickets (id) ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO event_seats
  (event_id, ticket_category_id, block_name, row_label, seat_number, seat_label)
SELECT tc.event_id, tc.id, tc.name,
       CONCAT('R', LPAD(FLOOR(seat_numbers.n / 20) + 1, 2, '0')),
       LPAD(MOD(seat_numbers.n, 20) + 1, 2, '0'),
       CONCAT(
         tc.name, '-R', LPAD(FLOOR(seat_numbers.n / 20) + 1, 2, '0'),
         '-S', LPAD(MOD(seat_numbers.n, 20) + 1, 2, '0')
       )
FROM ticket_categories tc
JOIN (
  SELECT ones.n + tens.n * 10 + hundreds.n * 100 + thousands.n * 1000 AS n
  FROM
    (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
     UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) ones
  CROSS JOIN
    (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
     UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) tens
  CROSS JOIN
    (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
     UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) hundreds
  CROSS JOIN
    (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
     UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) thousands
) seat_numbers ON seat_numbers.n < tc.quantity_total
WHERE tc.seating_type = 'NUMBERED';

CREATE TEMPORARY TABLE stagepass_ticket_seat_backfill (
  seat_id BIGINT UNSIGNED NOT NULL,
  ticket_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (seat_id),
  UNIQUE KEY ticket_seat_backfill_ticket_unique (ticket_id)
) ENGINE=InnoDB;

INSERT INTO stagepass_ticket_seat_backfill (seat_id, ticket_id)
SELECT assignments.seat_id, assignments.ticket_id
FROM (
  SELECT seat_ranked.id AS seat_id, ticket_ranked.ticket_id
  FROM (
    SELECT id, ticket_category_id,
           ROW_NUMBER() OVER (PARTITION BY ticket_category_id ORDER BY id) AS seat_number
    FROM event_seats
  ) seat_ranked
  JOIN (
    SELECT t.id AS ticket_id, t.ticket_category_id,
           ROW_NUMBER() OVER (PARTITION BY t.ticket_category_id ORDER BY t.id) AS seat_number
    FROM tickets t
    JOIN ticket_categories tc ON tc.id = t.ticket_category_id
    JOIN order_items oi ON oi.id = t.order_item_id
    JOIN orders o ON o.id = oi.order_id
    WHERE tc.seating_type = 'NUMBERED'
      AND t.status IN ('ACTIVE', 'CHECKED_IN')
      AND o.status = 'PAID'
  ) ticket_ranked
    ON ticket_ranked.ticket_category_id = seat_ranked.ticket_category_id
   AND ticket_ranked.seat_number = seat_ranked.seat_number
) assignments;

UPDATE event_seats seat
JOIN stagepass_ticket_seat_backfill assignments ON assignments.seat_id = seat.id
SET seat.assigned_ticket_id = assignments.ticket_id
WHERE seat.assigned_ticket_id IS NULL;

DROP TEMPORARY TABLE stagepass_ticket_seat_backfill;

ALTER TABLE checkin_records
  MODIFY COLUMN staff_assignment_id BIGINT UNSIGNED NULL,
  ADD COLUMN checked_in_by BIGINT UNSIGNED NULL AFTER staff_assignment_id;

UPDATE checkin_records ci
JOIN staff_event_assignments assignment ON assignment.id = ci.staff_assignment_id
SET ci.checked_in_by = assignment.user_id;

ALTER TABLE checkin_records
  MODIFY COLUMN checked_in_by BIGINT UNSIGNED NOT NULL,
  ADD CONSTRAINT checkins_user_fk FOREIGN KEY (checked_in_by) REFERENCES users (id);
