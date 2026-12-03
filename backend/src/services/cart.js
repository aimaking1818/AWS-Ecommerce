import { HttpError } from '../middleware/http.js'
import { pool, transaction } from '../database/db.js'

export const cartItemsSql = `
  SELECT ci.id,ci.product_id,ci.quantity,p.name,p.price,p.image_url,p.is_active,i.available_quantity,
         (ci.quantity*p.price)::numeric(15,2) AS subtotal
  FROM cart_items ci JOIN products p ON p.id=ci.product_id JOIN inventory i ON i.product_id=p.id
  WHERE ci.user_id=$1 ORDER BY ci.id
`

export async function lockCart(client, userId) {
  await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId])
}
export async function getCart(userId) {
  const { rows: [cart] } = await pool.query(`
    WITH items AS (${cartItemsSql})
    SELECT COALESCE(jsonb_agg(to_jsonb(items) || jsonb_build_object('price',price::text,'subtotal',subtotal::text) ORDER BY id),'[]') AS items,
           COALESCE(sum(subtotal),0)::numeric(15,2) AS total FROM items
  `, [userId])
  return cart
}
function checkStock(product, quantity) {
  if (!product?.is_active || product.available_quantity < quantity) throw new HttpError(409, 'Requested quantity is unavailable.')
  if (quantity > 99) throw new HttpError(400, 'Maximum quantity per product is 99.')
}
export async function addItem(userId, productId, quantity) {
  return transaction(async (client) => {
    await lockCart(client, userId)
    const { rows: [product] } = await client.query(`
      SELECT p.is_active,i.available_quantity,COALESCE(ci.quantity,0) AS current_quantity
      FROM products p JOIN inventory i ON i.product_id=p.id
      LEFT JOIN cart_items ci ON ci.product_id=p.id AND ci.user_id=$1 WHERE p.id=$2
    `, [userId, productId])
    if (!product) throw new HttpError(404, 'Product not found.')
    checkStock(product, product.current_quantity + quantity)
    const { rows: [item] } = await client.query(`
      INSERT INTO cart_items (user_id,product_id,quantity) VALUES ($1,$2,$3)
      ON CONFLICT (user_id,product_id) DO UPDATE SET quantity=cart_items.quantity+EXCLUDED.quantity
      RETURNING id,product_id,quantity
    `, [userId, productId, quantity])
    return item
  })
}
export async function changeItem(userId, itemId, quantity) {
  return transaction(async (client) => {
    await lockCart(client, userId)
    const { rows: [product] } = await client.query(`
      SELECT p.is_active,i.available_quantity FROM cart_items ci
      JOIN products p ON p.id=ci.product_id JOIN inventory i ON i.product_id=p.id
      WHERE ci.user_id=$1 AND ci.id=$2
    `, [userId, itemId])
    if (!product) throw new HttpError(404, 'Cart item not found.')
    checkStock(product, quantity)
    const { rows: [item] } = await client.query(`
      UPDATE cart_items SET quantity=$3 WHERE user_id=$1 AND id=$2 RETURNING id,product_id,quantity
    `, [userId, itemId, quantity])
    return item
  })
}
export async function removeItem(userId, itemId) {
  await transaction(async (client) => {
    await lockCart(client, userId)
    const { rowCount } = await client.query('DELETE FROM cart_items WHERE user_id=$1 AND id=$2', [userId, itemId])
    if (!rowCount) throw new HttpError(404, 'Cart item not found.')
  })
}
