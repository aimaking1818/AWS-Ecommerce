import { pool, transaction } from '../database/db.js'

const orderList = `
  SELECT o.id,o.total_amount,o.order_status,o.created_at,o.updated_at,o.processing_attempts,o.processing_exhausted_at,
    o.rejection_reason,u.name AS customer
  FROM orders o JOIN users u ON u.id=o.user_id
`
export async function adminOrders(status) {
  const { rows } = await pool.query(`${orderList} WHERE ($1::text IS NULL OR o.order_status=$1) ORDER BY o.id DESC`, [status])
  return rows
}
export async function dashboard() {
  return transaction(async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const { rows: [metrics] } = await client.query(`
      SELECT (SELECT count(*)::int FROM products WHERE is_active) AS products,
        (SELECT count(*)::int FROM users WHERE role='customer') AS customers,
        count(*)::int AS orders,
        count(*) FILTER (WHERE order_status='PENDING')::int AS pending,
        count(*) FILTER (WHERE order_status='CONFIRMED')::int AS confirmed,
        count(*) FILTER (WHERE order_status='REJECTED')::int AS rejected,
        COALESCE(sum(total_amount) FILTER (WHERE order_status='CONFIRMED'),0)::numeric(15,2) AS sales,
        (SELECT count(*)::int FROM inventory i JOIN products p ON p.id=i.product_id
            WHERE p.is_active AND i.available_quantity<=5) AS "lowStock" FROM orders
    `)
    const { rows: recentOrders } = await client.query(`${orderList} ORDER BY o.id DESC LIMIT 8`)
    const { rows: lowStockProducts } = await client.query(`
      SELECT p.id,p.name,i.available_quantity
      FROM inventory i JOIN products p ON p.id=i.product_id WHERE p.is_active AND i.available_quantity<=5
      ORDER BY i.available_quantity,p.id LIMIT 12
    `)
    const { rows: sales } = await client.query(`
      WITH dates AS (
        SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date - offset_days AS day FROM generate_series(0,6) AS offset_days
      )
      SELECT to_char(d.day,'YYYY-MM-DD') AS day, COALESCE(sum(o.total_amount),0)::numeric(15,2) AS total
      FROM dates d LEFT JOIN orders o
        ON o.order_status='CONFIRMED'
        AND o.updated_at >= (d.day::timestamp AT TIME ZONE 'Asia/Kolkata')
        AND o.updated_at < ((d.day+1)::timestamp AT TIME ZONE 'Asia/Kolkata')
      GROUP BY d.day ORDER BY d.day
    `)
    return { metrics, recentOrders, lowStockProducts, sales }
  })
}
