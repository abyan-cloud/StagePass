ALTER TABLE payments
  ADD COLUMN reconciliation_required TINYINT(1) NOT NULL DEFAULT 0 AFTER status;

ALTER TABLE payment_status_history
  ADD COLUMN reconciliation_required TINYINT(1) NOT NULL DEFAULT 0 AFTER provider_transaction_id;
