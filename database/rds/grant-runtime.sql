-- Run as cc_migrator after migrations and before starting or updating the API.
BEGIN;
GRANT SELECT ON users, categories, products, inventory, cart_items, orders, order_items TO cc_runtime;
GRANT INSERT ON users, products, inventory, cart_items, orders, order_items TO cc_runtime;
GRANT UPDATE ON products, inventory, cart_items, orders TO cc_runtime;
-- SELECT FOR UPDATE on the customer row needs UPDATE privilege on at least one column.
GRANT UPDATE (updated_at) ON users TO cc_runtime;
GRANT DELETE ON cart_items TO cc_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO cc_runtime;
COMMIT;
