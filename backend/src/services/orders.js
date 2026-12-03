import { randomUUID } from 'node:crypto'
import { HttpError } from '../middleware/http.js'
import { pool, transaction } from '../database/db.js'
import { lockCart } from './cart.js'

const orderFields = 'id,total_amount,order_status,payment_status,shipping_address,created_at,updated_at,processing_exhausted_at'

export async function createOrder(userId, key, shippingAddress, awsDispatch = false) {
  return transaction(async (client) => {
    await lockCart(client, userId)
    const { rows: [prior] } = await client.query(`
      SELECT ${orderFields}, $3::jsonb IS NULL OR shipping_address=$3::jsonb AS same_address
      FROM orders WHERE user_id=$1 AND idempotency_key=$2
    `, [userId, key, shippingAddress || null])
    if (prior) {
      const { same_address, ...order } = prior
      if (!same_address) throw new HttpError(409, 'This checkout key was already used with a different address.')
      return { order, created: false }
    }
    if (!shippingAddress) throw new HttpError(404, 'There is no previous order for this checkout.')
    // One SQL snapshot supplies both the priced items and their exact decimal total.
    const { rows: [cart] } = await client.query(`
      WITH lines AS (
        SELECT ci.product_id,ci.quantity,p.name,p.price,p.is_active,i.available_quantity
        FROM cart_items ci JOIN products p ON p.id=ci.product_id JOIN inventory i ON i.product_id=p.id
        WHERE ci.user_id=$1
      )
      SELECT count(*)::int AS count,
        bool_and(is_active AND available_quantity >= quantity) AS available,
        sum(price*quantity)::numeric(15,2) AS total,
        jsonb_agg(jsonb_build_object('product_id',product_id,'product_name',name,'quantity',quantity,'unit_price',price::text)) AS items
      FROM lines
    `, [userId])
    if (!cart.count) throw new HttpError(409, 'Your shopping bag is empty.')
    if (!cart.available) throw new HttpError(409, 'One or more items are unavailable. Review your shopping bag.')
    const correlationId = randomUUID()
    const { rows: [order] } = await client.query(`
      INSERT INTO orders (user_id,total_amount,shipping_address,idempotency_key,correlation_id,aws_dispatch_required)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${orderFields}
    `, [userId, cart.total, shippingAddress, key, correlationId, awsDispatch])
    await client.query(`
      INSERT INTO order_items (order_id,product_id,product_name,quantity,unit_price)
      SELECT $1,product_id,product_name,quantity,unit_price
      FROM jsonb_to_recordset($2::jsonb) AS item(product_id int,product_name text,quantity int,unit_price numeric)
    `, [order.id, JSON.stringify(cart.items)])
    await client.query('DELETE FROM cart_items WHERE user_id=$1', [userId])
    return { order, created: true, correlationId }
  })
}
export async function listOrders(userId) {
  const { rows } = await pool.query(`
    SELECT id,total_amount,order_status,payment_status,created_at,updated_at,processing_exhausted_at
    FROM orders WHERE user_id=$1 ORDER BY id DESC
  `, [userId])
  return rows
}
export async function getOrder(userId, orderId) {
  // Order items are immutable after creation. The ownership check precedes their read.
  const { rows: [order] } = await pool.query(`SELECT ${orderFields} FROM orders WHERE id=$1 AND user_id=$2`, [orderId, userId])
  if (!order) throw new HttpError(404, 'Order not found.')
  const { rows: items } = await pool.query(`
    SELECT id,product_id,product_name AS name,quantity,unit_price FROM order_items WHERE order_id=$1 ORDER BY id
  `, [orderId])
  return { order, items }
}
