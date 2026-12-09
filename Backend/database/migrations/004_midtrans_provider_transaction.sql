ALTER TABLE payments
  ADD COLUMN provider_transaction_id VARCHAR(180) NULL AFTER provider_reference,
  ADD UNIQUE KEY payments_provider_transaction_unique (provider, provider_transaction_id);
