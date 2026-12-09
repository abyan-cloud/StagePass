CREATE TABLE IF NOT EXISTS payment_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  payment_id BIGINT UNSIGNED NOT NULL,
  status ENUM('INITIATED', 'PENDING', 'PAID', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED', 'REFUNDED') NOT NULL,
  provider_status VARCHAR(80) NULL,
  provider_reference VARCHAR(180) NULL,
  provider_transaction_id VARCHAR(180) NULL,
  notification_payload JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY payment_history_payment_created_idx (payment_id, created_at),
  CONSTRAINT payment_history_payment_fk FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
