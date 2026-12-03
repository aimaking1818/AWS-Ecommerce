CREATE TABLE users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(100) NOT NULL,
  email varchar(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE categories (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(80) NOT NULL UNIQUE,
  description text NOT NULL
);
CREATE TABLE products (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id integer NOT NULL REFERENCES categories(id),
  name varchar(120) NOT NULL UNIQUE,
  description text NOT NULL,
  price numeric(12,2) NOT NULL CHECK (price BETWEEN 0.01 AND 9999999.99),
  image_url text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON products (category_id);
CREATE TABLE inventory (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id integer NOT NULL UNIQUE REFERENCES products(id),
  available_quantity integer NOT NULL DEFAULT 0 CHECK (available_quantity BETWEEN 0 AND 1000000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cart_items (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, product_id)
);
CREATE INDEX cart_items_product_idx ON cart_items (product_id);
CREATE TABLE orders (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  total_amount numeric(15,2) NOT NULL CHECK (total_amount > 0),
  order_status text NOT NULL DEFAULT 'PENDING' CHECK (order_status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  payment_status text NOT NULL DEFAULT 'CASH_ON_DELIVERY' CHECK (payment_status = 'CASH_ON_DELIVERY'),
  shipping_address jsonb NOT NULL CHECK (jsonb_typeof(shipping_address) = 'object'),
  idempotency_key varchar(128) NOT NULL,
  correlation_id uuid NOT NULL,
  processing_attempts smallint NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  processing_exhausted_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, idempotency_key)
);
CREATE INDEX orders_customer_history_idx ON orders (user_id, id DESC);
CREATE INDEX orders_pending_idx ON orders (next_attempt_at, id)
  WHERE order_status = 'PENDING' AND processing_exhausted_at IS NULL;
CREATE INDEX orders_status_time_idx ON orders (order_status, updated_at);
CREATE TABLE order_items (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id),
  product_name varchar(120) NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price > 0),
  UNIQUE(order_id, product_id)
);
CREATE INDEX order_items_product_idx ON order_items (product_id);
