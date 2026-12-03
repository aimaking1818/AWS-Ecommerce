// The caller owns the transaction and holds a write lock on the order row.
export async function processLockedOrder(client, order) {
  if (order.order_status !== 'PENDING' || order.processing_exhausted_at) {
    return { changed: false, status: order.order_status }
  }
  const { rows: lines } = await client.query(`
    SELECT oi.product_id,oi.quantity,i.available_quantity,p.is_active
    FROM order_items oi
    JOIN inventory i ON i.product_id=oi.product_id
    JOIN products p ON p.id=oi.product_id
    WHERE oi.order_id=$1 ORDER BY i.product_id
    FOR UPDATE OF i FOR SHARE OF p
  `, [order.id])
  const { rows: [expected] } = await client.query('SELECT count(*)::int AS count FROM order_items WHERE order_id=$1', [order.id])
  if (!lines.length || lines.length !== expected.count) throw new Error('Order inventory data is incomplete.')

  const unavailable = lines.some((line) => !line.is_active || line.quantity > line.available_quantity)
  const status = unavailable ? 'REJECTED' : 'CONFIRMED'
  if (!unavailable) {
    const { rowCount } = await client.query(`
      UPDATE inventory i SET available_quantity=i.available_quantity-oi.quantity,updated_at=now()
      FROM order_items oi WHERE oi.order_id=$1 AND oi.product_id=i.product_id
        AND i.available_quantity >= oi.quantity
    `, [order.id])
    if (rowCount !== lines.length) throw new Error('Inventory affected-row count differs from the order.')
  }
  await client.query(`
    UPDATE orders SET order_status=$2,rejection_reason=$3,updated_at=now() WHERE id=$1
  `, [order.id, status, unavailable ? 'INSUFFICIENT_OR_INACTIVE_STOCK' : null])
  return { changed: true, status }
}

// An adapter that already knows the order ID can call this inside its own transaction.
export async function processOrder(client, orderId) {
  const { rows: [order] } = await client.query(`
    SELECT id,order_status,processing_exhausted_at FROM orders WHERE id=$1 FOR UPDATE
  `, [orderId])
  if (!order) return { changed: false, status: null }
  return processLockedOrder(client, order)
}
