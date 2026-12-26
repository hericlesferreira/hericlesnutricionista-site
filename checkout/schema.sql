CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  lookup_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  method TEXT NOT NULL,
  installments INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  attribution TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  payment_id TEXT UNIQUE,
  installment_id TEXT,
  confirmed_at TEXT
);
CREATE INDEX IF NOT EXISTS orders_installment ON orders (installment_id);
CREATE TABLE IF NOT EXISTS payment_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  payment_id TEXT,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL,
  sent_at TEXT,
  lease_until TEXT
);
