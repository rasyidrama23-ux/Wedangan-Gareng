export const SUPABASE_SCHEMA_SQL = `-- Warung Wedangan Gareng - Solo (POS Cloud Schema)
-- Jalankan skrip ini di SQL Editor pada dashboard proyek Supabase Anda

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pos_tables (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'available',
  active_order_id TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL REFERENCES pos_tables(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  whatsapp TEXT NOT NULL DEFAULT '-',
  arrival_time TEXT NOT NULL,
  pax INTEGER NOT NULL DEFAULT 2,
  notes TEXT NOT NULL DEFAULT '',
  dp_amount INTEGER NOT NULL DEFAULT 0,
  dp_method TEXT NOT NULL DEFAULT 'cash',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'pcs',
  description TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  type TEXT NOT NULL,
  table_id TEXT,
  table_name TEXT,
  customer_name TEXT NOT NULL,
  pax INTEGER,
  discount_type TEXT NOT NULL DEFAULT 'nominal',
  discount_value INTEGER NOT NULL DEFAULT 0,
  dp_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  payment_json JSONB,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  purchase_number TEXT NOT NULL,
  date TEXT NOT NULL,
  supplier TEXT NOT NULL,
  total_amount INTEGER NOT NULL,
  funding_source TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity NUMERIC NOT NULL,
  unit TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  subtotal INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cash_flows (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  type TEXT NOT NULL,
  source TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reference_id TEXT
);

CREATE TABLE IF NOT EXISTS shift_closings (
  id TEXT PRIMARY KEY,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cashier_name TEXT NOT NULL,
  opening_cash INTEGER NOT NULL,
  total_cash_in INTEGER NOT NULL,
  total_cash_out INTEGER NOT NULL,
  expected_cash INTEGER NOT NULL,
  actual_physical_cash INTEGER NOT NULL,
  difference INTEGER NOT NULL,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_status_paid_at ON orders(status, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(date DESC);
CREATE INDEX IF NOT EXISTS idx_cash_flows_timestamp ON cash_flows(timestamp DESC);
`;
