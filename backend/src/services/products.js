import { HttpError } from '../middleware/http.js'
import { pool, transaction } from '../database/db.js'

const productFields = `p.id,p.name,p.description,p.price,p.image_url,p.is_active,p.featured,p.category_id,c.name AS category,i.available_quantity`
const productJoins = 'FROM products p JOIN categories c ON c.id=p.category_id JOIN inventory i ON i.product_id=p.id'
const sorts = {
  featured: 'p.featured DESC, p.id',
  popular: `COALESCE((SELECT sum(oi.quantity) FROM order_items oi JOIN orders o ON o.id=oi.order_id
    WHERE oi.product_id=p.id AND o.order_status='CONFIRMED'), 0) DESC, p.id DESC`,
  'price-asc': 'p.price ASC,p.id',
  'price-desc': 'p.price DESC,p.id',
  newest: 'p.created_at DESC,p.id DESC'
}

export async function listProducts({ q, category, minPrice, maxPrice, sort, limit }) {
  const { rows } = await pool.query(`
    SELECT ${productFields} ${productJoins}
    WHERE p.is_active
      AND ($1::text IS NULL OR strpos(lower(p.name || ' ' || p.description), lower($1)) > 0)
      AND ($2::text IS NULL OR lower(c.name)=lower($2))
      AND ($3::numeric IS NULL OR p.price >= $3)
      AND ($4::numeric IS NULL OR p.price <= $4)
    ORDER BY ${sorts[sort]}
    LIMIT $5
  `, [q, category, minPrice, maxPrice, limit])
  return rows
}
export async function getProduct(id) {
  const { rows: [product] } = await pool.query(`SELECT ${productFields} ${productJoins} WHERE p.id=$1 AND p.is_active`, [id])
  if (!product) throw new HttpError(404, 'Product not found.')
  return product
}
export async function saveProduct({ name, description, price, imageUrl, category, isActive }, id) {
  return transaction(async (client) => {
    const { rows: [group] } = await client.query('SELECT id FROM categories WHERE lower(name)=lower($1)', [category])
    if (!group) throw new HttpError(400, 'Unknown product category.')
    const params = [group.id, name, description, price, imageUrl, isActive]
    if (id) {
      const { rowCount } = await client.query(`
        UPDATE products SET category_id=$1,name=$2,description=$3,price=$4,image_url=$5,is_active=$6,updated_at=now() WHERE id=$7
      `, [...params, id])
      if (!rowCount) throw new HttpError(404, 'Product not found.')
    } else {
      const { rows: [product] } = await client.query(`
        INSERT INTO products (category_id,name,description,price,image_url,is_active) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id
      `, params)
      id = product.id
      await client.query('INSERT INTO inventory (product_id) VALUES ($1)', [id])
    }
    const { rows: [product] } = await client.query(`SELECT ${productFields} ${productJoins} WHERE p.id=$1`, [id])
    return product
  })
}
export async function retireProduct(id) {
  const { rowCount } = await pool.query('UPDATE products SET is_active=false,updated_at=now() WHERE id=$1', [id])
  if (!rowCount) throw new HttpError(404, 'Product not found.')
}
export async function listInventory() {
  const { rows } = await pool.query(`SELECT ${productFields} ${productJoins} ORDER BY p.name`)
  return rows
}
export async function setInventory(id, quantity, expectedQuantity) {
  return transaction(async (client) => {
    const { rows: [item] } = await client.query('SELECT available_quantity FROM inventory WHERE product_id=$1 FOR UPDATE', [id])
    if (!item) throw new HttpError(404, 'Product inventory not found.')
    if (expectedQuantity !== undefined && item.available_quantity !== expectedQuantity) {
      throw new HttpError(409, 'Stock changed. Review the new quantity and try again.')
    }
    await client.query('UPDATE inventory SET available_quantity=$2,updated_at=now() WHERE product_id=$1', [id, quantity])
    return { product_id: id, available_quantity: quantity }
  })
}
