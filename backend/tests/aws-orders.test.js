import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'

process.env.ORDER_PROCESSING_MODE = 'aws'
process.env.ORDER_QUEUE_URL = 'https://sqs.ap-south-1.amazonaws.com/123456789012/test'
process.env.ORDER_TOPIC_ARN = 'arn:aws:sns:ap-south-1:123456789012:test'
const { env } = await import('../src/config/env.js')
assert.equal(env.NODE_ENV, 'test')
assert.match(env.DB_NAME, /_test$/)
const database = await import('../src/database/db.js')
const { pool } = database
const { createOrder } = await import('../src/services/orders.js')
const { dispatchOrder } = await import('../src/aws/dispatch.js')
const { createHandler } = await import('../../workers/aws-order-processor/index.js')

test('AWS dispatch recovery and Lambda notification retries preserve committed inventory', async (t) => {
  t.after(() => pool.end())
  const key = randomUUID()
  const { rows: [user] } = await pool.query(
    "INSERT INTO users (name,email,password_hash) VALUES ('Dispatch Test',$1,'unused') RETURNING id", [key + '@example.test']
  )
  const { rows: [product] } = await pool.query(`
    INSERT INTO products (category_id,name,description,price,image_url)
    SELECT id,$1,'AWS test item',100,'/images/hero.webp' FROM categories ORDER BY id LIMIT 1 RETURNING id
  `, [key])
  await pool.query('INSERT INTO inventory (product_id,available_quantity) VALUES ($1,10)', [product.id])
  await pool.query('INSERT INTO cart_items (user_id,product_id,quantity) VALUES ($1,$2,2)', [user.id, product.id])
  const { order } = await createOrder(user.id, key, {
    recipient: 'Synthetic Buyer', line1: '1 Test Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001'
  }, true)
  await assert.rejects(dispatchOrder(order.id, async () => { throw Object.assign(new Error('Simulated SQS rejection'), { $metadata: { attempts: 1, httpStatusCode: 403 } }) }))
  const { rows: [pending] } = await pool.query('SELECT aws_enqueued_at FROM orders WHERE id=$1', [order.id])
  assert.equal(pending.aws_enqueued_at, null)
  let body
  assert.equal(await dispatchOrder(order.id, async ({ input }) => { body = input.MessageBody }), true)
  assert.equal(await dispatchOrder(order.id, async () => assert.fail('Already enqueued')), false)
  assert.deepEqual(Object.keys(JSON.parse(body)).sort(), ['correlationId', 'eventType', 'orderId', 'timestamp'])

  let sends = 0
  const handler = createHandler(async () => database, async ({ input }) => {
    sends++
    if (sends === 1) throw new Error('Simulated SNS failure')
    assert.equal(JSON.parse(input.Message).status, 'CONFIRMED')
  })
  const context = { getRemainingTimeInMillis: () => 60000 }
  const record = { messageId: 'valid', body }
  assert.deepEqual(await handler({ Records: [record, { messageId: 'bad', body: '{}' }] }, context), {
    batchItemFailures: [{ itemIdentifier: 'valid' }, { itemIdentifier: 'bad' }]
  })
  assert.deepEqual(await handler({ Records: [record, record] }, context), { batchItemFailures: [] })
  const { rows: [result] } = await pool.query(`
    SELECT order_status,aws_notified_at,available_quantity FROM orders
    JOIN inventory ON product_id=$2 WHERE orders.id=$1
  `, [order.id, product.id])
  assert.equal(result.order_status, 'CONFIRMED')
  assert.ok(result.aws_notified_at)
  assert.equal(result.available_quantity, 8)
  assert.equal(sends, 2)
})
