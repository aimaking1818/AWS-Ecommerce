ALTER TABLE orders
  ADD COLUMN aws_dispatch_required boolean NOT NULL DEFAULT false,
  ADD COLUMN aws_dispatch_started_at timestamptz,
  ADD COLUMN aws_enqueued_at timestamptz,
  ADD COLUMN aws_notified_at timestamptz;

CREATE INDEX orders_aws_dispatch_pending ON orders(id)
  WHERE aws_dispatch_required AND aws_enqueued_at IS NULL AND order_status = 'PENDING';
