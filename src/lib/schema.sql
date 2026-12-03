-- KidoVito Uganda PostgreSQL Schema
-- Compatible with standard PostgreSQL 15+ (Neon, Supabase, RDS, self-hosted) and embedded PGlite

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  short_label TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK (kind IN ('accessory', 'wallpaper')),
  thumb_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_categories_sort ON categories(sort_order);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  sku TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  description TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('accessory', 'wallpaper')),
  category TEXT NOT NULL,
  age_groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_ugx INTEGER NOT NULL CHECK (price_ugx >= 0),
  compare_at_ugx INTEGER,
  unit_label TEXT NOT NULL DEFAULT 'piece',
  stock_qty INTEGER NOT NULL DEFAULT 0,
  location_tag TEXT NOT NULL,
  posted_ago TEXT NOT NULL,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.90,
  review_count INTEGER NOT NULL DEFAULT 0,
  badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  compressed_kb INTEGER NOT NULL DEFAULT 28,
  original_kb INTEGER NOT NULL DEFAULT 160,
  wallpaper_specs JSONB,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_kind ON products(kind);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

CREATE TABLE IF NOT EXISTS gift_bundles (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  tagline TEXT NOT NULL,
  age_range_label TEXT NOT NULL,
  product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  item_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  bundle_price_ugx INTEGER NOT NULL,
  regular_price_ugx INTEGER NOT NULL,
  savings_ugx INTEGER NOT NULL,
  includes_gift_box BOOLEAN NOT NULL DEFAULT true,
  image TEXT NOT NULL,
  badge TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delivery_zones (
  id TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  name TEXT NOT NULL,
  areas TEXT NOT NULL,
  fee_ugx INTEGER NOT NULL,
  free_above_ugx INTEGER,
  eta_label TEXT NOT NULL,
  transport_mode TEXT NOT NULL,
  cod_allowed BOOLEAN NOT NULL DEFAULT true,
  cod_note TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_ref TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  momo_phone TEXT,
  delivery_zone_id TEXT NOT NULL REFERENCES delivery_zones(id),
  delivery_zone_name TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  subtotal_ugx INTEGER NOT NULL,
  delivery_fee_ugx INTEGER NOT NULL,
  discount_ugx INTEGER NOT NULL DEFAULT 0,
  total_ugx INTEGER NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('mtn_momo', 'airtel_money', 'card', 'cod')),
  payment_gateway TEXT NOT NULL CHECK (payment_gateway IN ('flutterwave', 'pesapal', 'manual_cod')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'awaiting_webhook', 'paid', 'cod_confirmed', 'failed')),
  gateway_reference TEXT,
  gift_note TEXT,
  items_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_orders_ref ON orders(order_ref);

CREATE TABLE IF NOT EXISTS payment_events (
  id TEXT PRIMARY KEY,
  order_ref TEXT NOT NULL,
  gateway TEXT NOT NULL,
  event_type TEXT NOT NULL,
  gateway_tx_id TEXT UNIQUE NOT NULL,
  amount_ugx INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'UGX',
  signature_valid BOOLEAN NOT NULL DEFAULT false,
  raw_payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS compressed_assets (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  format TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  original_bytes INTEGER NOT NULL,
  compressed_bytes INTEGER NOT NULL,
  savings_percent NUMERIC(5, 2) NOT NULL,
  public_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  auth_provider TEXT NOT NULL DEFAULT 'credentials' CHECK (auth_provider IN ('credentials', 'google', 'admin')),
  email_verified BOOLEAN NOT NULL DEFAULT false,
  phone_verified BOOLEAN NOT NULL DEFAULT false,
  avatar_url TEXT,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

CREATE TABLE IF NOT EXISTS verification_challenges (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  email_code_hash TEXT NOT NULL,
  phone_code_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  phone_verified BOOLEAN NOT NULL DEFAULT false,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
