INSERT INTO venues (name, city, address, capacity) VALUES
  ('Stadion Madya GBK', 'Jakarta', 'Kompleks Gelora Bung Karno, Senayan, Jakarta Pusat', 9000),
  ('JIExpo Kemayoran', 'Jakarta', 'Gedung Pusat Niaga, Arena JIExpo, Jakarta Pusat', 5000),
  ('Eldorado Dome', 'Bandung', 'Jalan Dr. Setiabudi No. 438, Bandung', 4000)
ON DUPLICATE KEY UPDATE address = VALUES(address), capacity = VALUES(capacity);

INSERT INTO events (
  venue_id, slug, title, description, category, status, starts_at, ends_at, sales_start_at, sales_end_at
)
SELECT v.id, event_data.slug, event_data.title, event_data.description, event_data.category,
       'PUBLISHED', event_data.starts_at, event_data.ends_at, event_data.sales_start_at, event_data.sales_end_at
FROM (
  SELECT 'Stadion Madya GBK' AS venue_name, 'Jakarta' AS city, 'aurora-sound-festival-2026' AS slug,
         'Aurora Sound Festival 2026' AS title,
         'Tiga hari merayakan musik Indonesia di tengah kota bersama penampil lintas genre.' AS description,
         'Festival Musik' AS category, '2026-12-18 15:00:00' AS starts_at, '2026-12-20 23:00:00' AS ends_at,
         '2026-10-01 00:00:00' AS sales_start_at, '2026-12-20 18:00:00' AS sales_end_at
  UNION ALL
  SELECT 'JIExpo Kemayoran', 'Jakarta', 'jakarta-jazz-nights-2026', 'Jakarta Jazz Nights',
         'Satu malam menikmati jazz, soul, dan pop dalam aransemen spesial musisi Indonesia.',
         'Jazz', '2026-11-28 18:30:00', '2026-11-28 23:59:00', '2026-10-15 00:00:00', '2026-11-28 20:00:00'
  UNION ALL
  SELECT 'Eldorado Dome', 'Bandung', 'ruang-sore-bandung-2026', 'Ruang Sore: Bandung',
         'Pertunjukan intim bersama Kunto Aji, Sal Priadi, dan Sisir Tanah.',
         'Indie / Folk', '2026-12-12 19:00:00', '2026-12-12 23:59:00', '2026-10-20 00:00:00', '2026-12-12 20:00:00'
) AS event_data
JOIN venues v ON v.name = event_data.venue_name AND v.city = event_data.city
ON DUPLICATE KEY UPDATE
  title = VALUES(title),
  description = VALUES(description),
  category = VALUES(category),
  status = VALUES(status),
  starts_at = VALUES(starts_at),
  ends_at = VALUES(ends_at),
  sales_start_at = VALUES(sales_start_at),
  sales_end_at = VALUES(sales_end_at);

INSERT INTO ticket_categories (event_id, name, description, price, quantity_total, max_per_order)
SELECT e.id, category_data.name, category_data.description, category_data.price, category_data.quantity_total, category_data.max_per_order
FROM (
  SELECT 'aurora-sound-festival-2026' AS slug, 'Festival Pass' AS name, 'Akses festival 1 hari, area reguler' AS description,
         425000 AS price, 3000 AS quantity_total, 6 AS max_per_order
  UNION ALL
  SELECT 'aurora-sound-festival-2026', 'Weekend Pass', 'Akses reguler selama 3 hari', 1050000, 1200, 4
  UNION ALL
  SELECT 'jakarta-jazz-nights-2026', 'Silver', 'Tempat duduk kategori Silver', 325000, 1800, 8
  UNION ALL
  SELECT 'jakarta-jazz-nights-2026', 'Gold', 'Tempat duduk kategori Gold', 575000, 800, 6
  UNION ALL
  SELECT 'ruang-sore-bandung-2026', 'Regular', 'Akses berdiri area reguler', 280000, 1500, 6
  UNION ALL
  SELECT 'ruang-sore-bandung-2026', 'Priority', 'Akses masuk lebih awal', 450000, 400, 4
) AS category_data
JOIN events e ON e.slug = category_data.slug
ON DUPLICATE KEY UPDATE
  description = VALUES(description),
  price = VALUES(price),
  quantity_total = GREATEST(ticket_categories.quantity_total, VALUES(quantity_total)),
  max_per_order = VALUES(max_per_order);
