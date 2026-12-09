Request validation is kept near the API boundary:

- `auth-validator.js` validates registration, login, reservations, refunds, and
  ticket check-ins, idempotency keys, and refund review decisions.
- `event-validator.js` validates event search, category, location, date, price,
  sorting, pagination, and slug inputs.

Controllers parse request data before calling services; service-layer checks
still enforce database-dependent rules such as ownership and ticket inventory.
Order creation requires an `Idempotency-Key` header. The checkout client keeps
the same key for retries of the same selection; the backend rejects reuse of a
key for a different selection.

