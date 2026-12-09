UPDATE ticket_categories
SET seating_type = 'NUMBERED'
WHERE LOWER(description) LIKE '%tempat duduk%';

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
