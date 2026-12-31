-- hosted.py init applies this as project owner after schema creation, then sets the login password.
-- Safe to repeat. An existing role keeps its login and password.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'world_menu_api') THEN
    CREATE ROLE world_menu_api NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;
GRANT USAGE ON SCHEMA world_menu TO world_menu_api;
GRANT SELECT ON ALL TABLES IN SCHEMA world_menu TO world_menu_api;
GRANT INSERT, UPDATE, DELETE ON world_menu.profiles,world_menu.cart,world_menu.menus,world_menu.menu_items TO world_menu_api;
GRANT INSERT ON world_menu.merges,world_menu.deleted_users,world_menu.reports TO world_menu_api;
GRANT UPDATE ON world_menu.rates TO world_menu_api;
ALTER TABLE world_menu.countries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.countries;
CREATE POLICY api_only ON world_menu.countries FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.dishes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.dishes;
CREATE POLICY api_only ON world_menu.dishes FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.profiles;
CREATE POLICY api_only ON world_menu.profiles FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.deleted_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.deleted_users;
CREATE POLICY api_only ON world_menu.deleted_users FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.cart ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.cart;
CREATE POLICY api_only ON world_menu.cart FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.merges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.merges;
CREATE POLICY api_only ON world_menu.merges FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.menus ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.menus;
CREATE POLICY api_only ON world_menu.menus FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.menu_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.menu_items;
CREATE POLICY api_only ON world_menu.menu_items FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.rates;
CREATE POLICY api_only ON world_menu.rates FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.reports;
CREATE POLICY api_only ON world_menu.reports FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
ALTER TABLE world_menu.hidden_menus ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS api_only ON world_menu.hidden_menus;
CREATE POLICY api_only ON world_menu.hidden_menus FOR ALL TO world_menu_api USING (current_user = 'world_menu_api') WITH CHECK (current_user = 'world_menu_api');
