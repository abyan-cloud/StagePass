CREATE TABLE IF NOT EXISTS roles (
  id SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  role_code VARCHAR(32) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY roles_role_code_unique (role_code)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO roles (id, role_code, display_name) VALUES
  (1, 'CUSTOMER', 'Customer'),
  (2, 'STAFF', 'Staff'),
  (3, 'ADMIN', 'Administrator');

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  role_id SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(320) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  account_status ENUM('ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY users_email_unique (email),
  KEY users_role_idx (role_id),
  CONSTRAINT users_role_fk FOREIGN KEY (role_id) REFERENCES roles (id)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME(3) NULL,
  PRIMARY KEY (token_hash),
  KEY auth_sessions_user_expiry_idx (user_id, expires_at),
  KEY auth_sessions_expiry_idx (expires_at),
  CONSTRAINT auth_sessions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  window_started_at DATETIME(3) NOT NULL,
  attempts INT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (bucket_hash),
  KEY auth_rate_limits_window_idx (window_started_at)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS venues (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(180) NOT NULL,
  city VARCHAR(100) NOT NULL,
  address VARCHAR(500) NOT NULL,
  capacity INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY venues_name_city_unique (name, city),
  KEY venues_city_idx (city)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  venue_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  slug VARCHAR(180) NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(100) NOT NULL,
  status ENUM('DRAFT', 'PUBLISHED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
  starts_at DATETIME(3) NOT NULL,
  ends_at DATETIME(3) NOT NULL,
  sales_start_at DATETIME(3) NULL,
  sales_end_at DATETIME(3) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY events_slug_unique (slug),
  KEY events_status_start_idx (status, starts_at),
  KEY events_category_start_idx (category, status, starts_at),
  KEY events_venue_status_start_idx (venue_id, status, starts_at),
  CONSTRAINT events_venue_fk FOREIGN KEY (venue_id) REFERENCES venues (id),
  CONSTRAINT events_creator_fk FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT events_dates_chk CHECK (ends_at > starts_at),
  CONSTRAINT events_sales_dates_chk CHECK (
    sales_start_at IS NULL OR sales_end_at IS NULL OR sales_end_at >= sales_start_at
  )
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  price DECIMAL(12, 2) UNSIGNED NOT NULL,
  quantity_total INT UNSIGNED NOT NULL,
  quantity_sold INT UNSIGNED NOT NULL DEFAULT 0,
  quantity_reserved INT UNSIGNED NOT NULL DEFAULT 0,
  max_per_order SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  seating_type ENUM('NUMBERED', 'STANDING') NOT NULL DEFAULT 'STANDING',
  sales_start_at DATETIME(3) NULL,
  sales_end_at DATETIME(3) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY ticket_categories_event_name_unique (event_id, name),
  KEY ticket_categories_event_active_price_idx (event_id, is_active, price),
  CONSTRAINT ticket_categories_event_fk FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT ticket_categories_inventory_chk CHECK (
    quantity_sold + quantity_reserved <= quantity_total
  ),
  CONSTRAINT ticket_categories_max_order_chk CHECK (max_per_order > 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  order_number CHAR(36) NOT NULL,
  idempotency_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  status ENUM('PENDING', 'PAID', 'CANCELLED', 'EXPIRED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
  currency CHAR(3) NOT NULL DEFAULT 'IDR',
  subtotal DECIMAL(14, 2) UNSIGNED NOT NULL,
  total DECIMAL(14, 2) UNSIGNED NOT NULL,
  expires_at DATETIME(3) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY orders_order_number_unique (order_number),
  UNIQUE KEY orders_user_idempotency_unique (user_id, idempotency_key),
  KEY orders_user_created_idx (user_id, created_at),
  KEY orders_status_expiry_idx (status, expires_at),
  CONSTRAINT orders_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT orders_total_chk CHECK (total >= subtotal)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  ticket_category_id BIGINT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  unit_price DECIMAL(12, 2) UNSIGNED NOT NULL,
  line_total DECIMAL(14, 2) UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY order_items_order_category_unique (order_id, ticket_category_id),
  KEY order_items_category_idx (ticket_category_id),
  CONSTRAINT order_items_order_fk FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT order_items_category_fk FOREIGN KEY (ticket_category_id) REFERENCES ticket_categories (id),
  CONSTRAINT order_items_quantity_chk CHECK (quantity > 0),
  CONSTRAINT order_items_total_chk CHECK (line_total = quantity * unit_price)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  ticket_category_id BIGINT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  status ENUM('ACTIVE', 'CONSUMED', 'RELEASED', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
  expires_at DATETIME(3) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY reservations_order_category_unique (order_id, ticket_category_id),
  KEY reservations_expiry_status_idx (status, expires_at),
  CONSTRAINT reservations_order_fk FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT reservations_category_fk FOREIGN KEY (ticket_category_id) REFERENCES ticket_categories (id),
  CONSTRAINT reservations_quantity_chk CHECK (quantity > 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  provider VARCHAR(40) NOT NULL,
  provider_reference VARCHAR(180) NULL,
  provider_transaction_id VARCHAR(180) NULL,
  idempotency_key VARCHAR(100) NULL,
  payment_method VARCHAR(80) NULL,
  provider_status VARCHAR(80) NULL,
  redirect_url VARCHAR(1000) NULL,
  qr_data TEXT NULL,
  virtual_account VARCHAR(80) NULL,
  expires_at DATETIME(3) NULL,
  status ENUM('INITIATED', 'PENDING', 'PAID', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED', 'REFUNDED') NOT NULL DEFAULT 'INITIATED',
  reconciliation_required TINYINT(1) NOT NULL DEFAULT 0,
  amount DECIMAL(14, 2) UNSIGNED NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'IDR',
  paid_at DATETIME(3) NULL,
  notification_payload JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY payments_provider_reference_unique (provider, provider_reference),
  UNIQUE KEY payments_provider_transaction_unique (provider, provider_transaction_id),
  UNIQUE KEY payments_idempotency_unique (idempotency_key),
  KEY payments_order_status_idx (order_id, status),
  CONSTRAINT payments_order_fk FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT payments_amount_chk CHECK (amount > 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  payment_id BIGINT UNSIGNED NOT NULL,
  status ENUM('INITIATED', 'PENDING', 'PAID', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED', 'REFUNDED') NOT NULL,
  provider_status VARCHAR(80) NULL,
  provider_reference VARCHAR(180) NULL,
  provider_transaction_id VARCHAR(180) NULL,
  reconciliation_required TINYINT(1) NOT NULL DEFAULT 0,
  notification_payload JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY payment_history_payment_created_idx (payment_id, created_at),
  CONSTRAINT payment_history_payment_fk FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_event_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  event_id BIGINT UNSIGNED NOT NULL,
  assigned_by BIGINT UNSIGNED NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY staff_assignment_user_event_unique (user_id, event_id),
  UNIQUE KEY staff_assignment_id_event_unique (id, event_id),
  KEY staff_assignments_event_active_idx (event_id, is_active),
  CONSTRAINT staff_assignments_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT staff_assignments_event_fk FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT staff_assignments_assigned_by_fk FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tickets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_item_id BIGINT UNSIGNED NOT NULL,
  event_id BIGINT UNSIGNED NOT NULL,
  ticket_category_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  ticket_code VARCHAR(40) NOT NULL,
  qr_token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status ENUM('ACTIVE', 'CHECKED_IN', 'REFUNDED', 'VOID') NOT NULL DEFAULT 'ACTIVE',
  issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY tickets_code_unique (ticket_code),
  UNIQUE KEY tickets_qr_hash_unique (qr_token_hash),
  KEY tickets_user_event_idx (user_id, event_id),
  KEY tickets_order_item_idx (order_item_id),
  KEY tickets_event_status_idx (event_id, status),
  CONSTRAINT tickets_order_item_fk FOREIGN KEY (order_item_id) REFERENCES order_items (id),
  CONSTRAINT tickets_event_fk FOREIGN KEY (event_id) REFERENCES events (id),
  CONSTRAINT tickets_category_fk FOREIGN KEY (ticket_category_id) REFERENCES ticket_categories (id),
  CONSTRAINT tickets_user_fk FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_seats (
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

CREATE TABLE IF NOT EXISTS checkin_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_id BIGINT UNSIGNED NOT NULL,
  event_id BIGINT UNSIGNED NOT NULL,
  staff_assignment_id BIGINT UNSIGNED NULL,
  checked_in_by BIGINT UNSIGNED NOT NULL,
  checked_in_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY checkins_ticket_unique (ticket_id),
  KEY checkins_event_checked_idx (event_id, checked_in_at),
  CONSTRAINT checkins_ticket_fk FOREIGN KEY (ticket_id) REFERENCES tickets (id),
  CONSTRAINT checkins_event_fk FOREIGN KEY (event_id) REFERENCES events (id),
  CONSTRAINT checkins_user_fk FOREIGN KEY (checked_in_by) REFERENCES users (id),
  CONSTRAINT checkins_staff_assignment_event_fk
    FOREIGN KEY (staff_assignment_id, event_id)
    REFERENCES staff_event_assignments (id, event_id)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refunds (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  payment_id BIGINT UNSIGNED NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  processed_by BIGINT UNSIGNED NULL,
  amount DECIMAL(14, 2) UNSIGNED NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  status ENUM('REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED') NOT NULL DEFAULT 'REQUESTED',
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY refunds_order_status_idx (order_id, status),
  KEY refunds_status_requested_idx (status, requested_at),
  CONSTRAINT refunds_order_fk FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT refunds_payment_fk FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE SET NULL,
  CONSTRAINT refunds_requester_fk FOREIGN KEY (requested_by) REFERENCES users (id),
  CONSTRAINT refunds_processor_fk FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT refunds_amount_chk CHECK (amount > 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refund_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  refund_id BIGINT UNSIGNED NOT NULL,
  status ENUM('REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED') NOT NULL,
  changed_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY refund_history_refund_created_idx (refund_id, created_at),
  CONSTRAINT refund_history_refund_fk FOREIGN KEY (refund_id) REFERENCES refunds (id) ON DELETE CASCADE,
  CONSTRAINT refund_history_user_fk FOREIGN KEY (changed_by) REFERENCES users (id)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
