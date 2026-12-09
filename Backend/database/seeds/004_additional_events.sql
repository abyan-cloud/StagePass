INSERT INTO venues (name, city, address, capacity) VALUES
  ('Taman Budaya Yogyakarta', 'Yogyakarta', 'Jalan Sriwedari No. 1, Yogyakarta', 1800),
  ('Grand City Convention Hall', 'Surabaya', 'Jalan Walikota Mustajab No. 1, Surabaya', 2500),
  ('Sasana Budaya Ganesha', 'Bandung', 'Jalan Tamansari No. 73, Bandung', 1500)
ON DUPLICATE KEY UPDATE id = venues.id;

INSERT INTO events (
  venue_id, slug, title, description, category, status, starts_at, ends_at,
  sales_start_at, sales_end_at
)
SELECT v.id, event_data.slug, event_data.title, event_data.description,
       event_data.category, 'PUBLISHED', event_data.starts_at, event_data.ends_at,
       event_data.sales_start_at, event_data.sales_end_at
FROM (
  SELECT 'Taman Budaya Yogyakarta' AS venue_name, 'Yogyakarta' AS city,
         'nada-di-taman-yogyakarta-2027' AS slug,
         'Nada di Taman: Yogyakarta' AS title,
         'Satu malam musik akustik dan folk dalam suasana hangat di pusat budaya Yogyakarta.' AS description,
         'Acoustic / Folk' AS category,
         '2027-03-20 18:00:00' AS starts_at, '2027-03-20 22:30:00' AS ends_at,
         '2026-12-10 00:00:00' AS sales_start_at, '2027-03-20 20:30:00' AS sales_end_at
  UNION ALL
  SELECT 'Grand City Convention Hall', 'Surabaya',
         'surabaya-soundwave-2027', 'Surabaya Soundwave 2027',
         'Festival musik lintas genre dengan panggung utama dan area berdiri.',
         'Festival Musik',
         '2027-04-17 16:00:00', '2027-04-17 23:00:00',
         '2026-12-10 00:00:00', '2027-04-17 20:00:00'
  UNION ALL
  SELECT 'Sasana Budaya Ganesha', 'Bandung',
         'bandung-jazz-in-bloom-2027', 'Bandung Jazz in Bloom',
         'Pertunjukan jazz dan soul dengan pilihan tempat duduk bernomor dan area umum.',
         'Jazz / Soul',
         '2027-05-22 18:30:00', '2027-05-22 23:00:00',
         '2026-12-10 00:00:00', '2027-05-22 20:30:00'
) AS event_data
JOIN venues v ON v.name = event_data.venue_name AND v.city = event_data.city
ON DUPLICATE KEY UPDATE id = events.id;

INSERT INTO ticket_categories
  (event_id, name, description, price, quantity_total, max_per_order, seating_type)
SELECT e.id, category_data.name, category_data.description, category_data.price,
       category_data.quantity_total, category_data.max_per_order, category_data.seating_type
FROM (
  SELECT 'nada-di-taman-yogyakarta-2027' AS slug, 'Reserved Seat' AS name,
         'Kursi bernomor di area utama' AS description,
         450000 AS price, 80 AS quantity_total, 6 AS max_per_order,
         'NUMBERED' AS seating_type
  UNION ALL
  SELECT 'nada-di-taman-yogyakarta-2027', 'Lawn',
         'Area berdiri terbuka', 250000, 300, 6, 'STANDING'
  UNION ALL
  SELECT 'surabaya-soundwave-2027', 'Festival Floor',
         'Area berdiri reguler', 325000, 700, 6, 'STANDING'
  UNION ALL
  SELECT 'surabaya-soundwave-2027', 'Priority Floor',
         'Area berdiri prioritas dengan akses lebih awal', 550000, 120, 4, 'STANDING'
  UNION ALL
  SELECT 'bandung-jazz-in-bloom-2027', 'Front Row Seat',
         'Kursi bernomor di baris depan', 600000, 60, 4, 'NUMBERED'
  UNION ALL
  SELECT 'bandung-jazz-in-bloom-2027', 'General Admission',
         'Area umum berdiri', 350000, 240, 6, 'STANDING'
) AS category_data
JOIN events e ON e.slug = category_data.slug
ON DUPLICATE KEY UPDATE id = ticket_categories.id;

INSERT IGNORE INTO event_seats
  (event_id, ticket_category_id, block_name, row_label, seat_number, seat_label)
SELECT tc.event_id, tc.id, tc.name,
       CONCAT('R', LPAD(FLOOR(seat_numbers.n / 10) + 1, 2, '0')),
       LPAD(MOD(seat_numbers.n, 10) + 1, 2, '0'),
       CONCAT(
         tc.name, '-R', LPAD(FLOOR(seat_numbers.n / 10) + 1, 2, '0'),
         '-S', LPAD(MOD(seat_numbers.n, 10) + 1, 2, '0')
       )
FROM ticket_categories tc
JOIN events e ON e.id = tc.event_id
JOIN (
  SELECT ones.n + tens.n * 10 AS n
  FROM
    (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
     UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) ones
  CROSS JOIN
    (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
     UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) tens
) seat_numbers ON seat_numbers.n < tc.quantity_total
WHERE e.slug IN ('nada-di-taman-yogyakarta-2027', 'bandung-jazz-in-bloom-2027')
  AND tc.seating_type = 'NUMBERED';
