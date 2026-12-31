-- Keep app data outside Supabase's exposed public schema.
CREATE SCHEMA IF NOT EXISTS world_menu;
REVOKE ALL ON SCHEMA world_menu FROM PUBLIC;
SET search_path TO world_menu;

CREATE TABLE IF NOT EXISTS countries (
  code text PRIMARY KEY,
  position int NOT NULL,
  info jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS dishes (
  id text PRIMARY KEY,
  country_code text NOT NULL REFERENCES countries,
  position int NOT NULL,
  info jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY,
  username text NOT NULL,
  currency text NOT NULL DEFAULT 'USD'
);
CREATE TABLE IF NOT EXISTS deleted_users (
  id uuid PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS cart (
  owner uuid REFERENCES profiles ON DELETE CASCADE,
  dish_id text REFERENCES dishes,
  quantity int NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY(owner, dish_id)
);
CREATE TABLE IF NOT EXISTS merges (
  owner uuid REFERENCES profiles ON DELETE CASCADE,
  merge_id uuid,
  payload jsonb NOT NULL,
  result jsonb NOT NULL,
  PRIMARY KEY(owner, merge_id)
);
CREATE TABLE IF NOT EXISTS menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner uuid NOT NULL REFERENCES profiles ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('private','public','unlisted')),
  is_anonymous boolean NOT NULL,
  share_token uuid UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((share_token IS NULL) = (visibility='private'))
);
CREATE INDEX IF NOT EXISTS menus_owner ON menus(owner);
CREATE INDEX IF NOT EXISTS menus_public ON menus(updated_at DESC, id DESC) WHERE visibility='public';
CREATE TABLE IF NOT EXISTS menu_items (
  menu_id uuid REFERENCES menus ON DELETE CASCADE,
  dish_id text REFERENCES dishes,
  quantity int NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY(menu_id, dish_id)
);
CREATE TABLE IF NOT EXISTS reports (
  menu_id uuid REFERENCES menus ON DELETE CASCADE,
  reporter uuid REFERENCES profiles ON DELETE CASCADE,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(menu_id, reporter)
);
CREATE INDEX IF NOT EXISTS reports_reporter ON reports(reporter);
-- Only the owner writes this table. The API role can read it but not hide or restore menus.
CREATE TABLE IF NOT EXISTS hidden_menus (
  menu_id uuid PRIMARY KEY REFERENCES menus ON DELETE CASCADE,
  hidden_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rates (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  fetched_at timestamptz,
  attempted_at timestamptz,
  rate_date date,
  quotes jsonb
);
INSERT INTO rates DEFAULT VALUES ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS cart_dish ON world_menu.cart (dish_id);
CREATE INDEX IF NOT EXISTS dishes_country ON world_menu.dishes (country_code, position);
CREATE INDEX IF NOT EXISTS menu_items_dish ON world_menu.menu_items (dish_id);
