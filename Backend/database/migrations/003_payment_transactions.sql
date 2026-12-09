ALTER TABLE payments
  MODIFY COLUMN status ENUM(
    'INITIATED',
    'PENDING',
    'PAID',
    'SUCCEEDED',
    'FAILED',
    'EXPIRED',
    'CANCELLED',
    'REFUNDED'
  ) NOT NULL DEFAULT 'INITIATED',
  ADD COLUMN payment_method VARCHAR(80) NULL AFTER idempotency_key,
  ADD COLUMN provider_status VARCHAR(80) NULL AFTER payment_method,
  ADD COLUMN redirect_url VARCHAR(1000) NULL AFTER provider_status,
  ADD COLUMN qr_data TEXT NULL AFTER redirect_url,
  ADD COLUMN virtual_account VARCHAR(80) NULL AFTER qr_data,
  ADD COLUMN expires_at DATETIME(3) NULL AFTER virtual_account,
  ADD COLUMN notification_payload JSON NULL AFTER paid_at;
