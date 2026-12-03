import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { env } from '../src/config/env.js'

assert.equal(env.NODE_ENV, 'test', 'Use NODE_ENV=test with a dedicated test database.')
assert.match(env.DB_NAME, /_test$/, 'Test database name must end in _test.')
const { app } = await import('../src/app.js')
const { pool, transaction } = await import('../src/database/db.js')
const { processOrder } = await import('../../shared/order-processing/processor.js')
const { processNextOrder } = await import('../../workers/local-order-worker/run.js')
const fresh = randomUUID()
const password = randomUUID()
const address = { recipient: 'Demo Customer', line1: '42 Example Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' }

test('CloudCommerce API and PostgreSQL worker', async (t) => {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await pool.end() })
  const base = 'http://127.0.0.1:' + server.address().port
  async function request(path, { status = 200, method = 'GET', token, body, key } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(key ? { 'Idempotency-Key': key } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    const result = await response.json()
    assert.equal(response.status, status, `${method} ${path}: ${result.error || 'unexpected response status'}`)
    return result
  }
  const register = async (suffix) => request('/api/auth/register', {
    method: 'POST', status: 201, body: { name: 'Demo ' + suffix, email: `${fresh}-${suffix}@example.test`, password }
  })
  const checkout = async (token, key, status = 201, body = { shippingAddress: address }) =>
    request('/api/orders', { method: 'POST', token, key, status, body })
  const add = async (token, productId, quantity) =>
    request('/api/cart', { method: 'POST', token, status: 201, body: { productId, quantity } })
  let customer
  let other
  let administrator
  let productId
  let stockBefore
  let orderId
  let restartOrderId

  await t.test('liveness, database readiness, and seeded catalogue', async () => {
    assert.equal((await request('/health')).status, 'ok')
    assert.equal((await request('/ready')).status, 'ready')
    const { products } = await request('/api/products')
    assert.ok(products.length >= 30)
    assert.equal(new Set(products.map((item) => item.category)).size, 7)
    const filtered = await request('/api/products?q=auralis&category=headphones&maxPrice=5000&sort=price-asc')
    assert.deepEqual(filtered.products.map((item) => item.name), ['Auralis Pocket Buds'])
    await request('/api/products?minPrice=5000&maxPrice=1', { status: 400 })
    await request('/api/products/9999999999', { status: 400 })
  })

  await t.test('registration, login, duplicate email, and role boundaries', async () => {
    customer = await register('customer')
    other = await register('other')
    assert.equal(customer.user.role, 'customer')
    assert.equal((await request('/api/auth/me', { token: customer.token })).user.id, customer.user.id)
    const login = (body, status = 200) => request('/api/auth/login', { method: 'POST', body, status })
    assert.equal((await login({ email: customer.user.email.toUpperCase(), password })).user.id, customer.user.id)
    await login({ email: customer.user.email, password: 'incorrect-password' }, 401)
    await request('/api/auth/register', {
      method: 'POST', status: 409, body: { name: 'Duplicate', email: customer.user.email, password }
    })
    await request('/api/auth/register', {
      method: 'POST', status: 400, body: { name: 'Admin?', email: 'invalid-role@example.test', password, role: 'admin' }
    })
    await request('/api/admin/dashboard', { status: 401 })
    await request('/api/admin/dashboard', { token: customer.token, status: 403 })
    await request('/api/admin/inventory/1', { method: 'PUT', token: customer.token, status: 403, body: { quantity: 10 } })
    await request('/api/products/1', { method: 'DELETE', token: customer.token, status: 403 })
    administrator = await login({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
    assert.equal(administrator.user.role, 'admin')
  })

  await t.test('product CRUD and inventory validation', async () => {
    const token = administrator.token
    const body = {
      name: 'Integration Notebook ' + fresh, description: 'A test notebook for an isolated database.',
      category: 'Laptops', price: '1250.25', imageUrl: '/images/laptops.webp'
    }
    const { product } = await request('/api/products', { method: 'POST', token, status: 201, body })
    productId = product.id
    const suffix = '/api/products/' + productId
    assert.equal((await request(suffix)).product.price, '1250.25')
    await request(suffix, { method: 'PUT', token, body: { ...body, price: '1250.26' } })
    assert.equal((await request(suffix)).product.price, '1250.26')
    await request(suffix, { method: 'PUT', token, body: { ...body, price: '-2' }, status: 400 })
    const stock = '/api/admin/inventory/' + productId
    await request(stock, { method: 'PUT', token, body: { quantity: -1 }, status: 400 })
    await request(stock, { method: 'PUT', token, body: { quantity: 4, expectedQuantity: 1 }, status: 409 })
    await request(stock, { method: 'PUT', token, body: { quantity: 4, expectedQuantity: 0 } })
    stockBefore = 4
  })

  await t.test('cart CRUD, cart ownership, and one cart row per product', async () => {
    const { token } = customer
    const { item } = await add(token, productId, 1)
    await add(token, productId, 1)
    const items = await request('/api/cart', { token })
    assert.equal(items.items.length, 1)
    assert.equal(items.items[0].quantity, 2)
    assert.equal(items.total, '2500.52')
    const path = '/api/cart/' + item.id
    await request(path, { method: 'PUT', token: other.token, status: 404, body: { quantity: 1 } })
    await request(path, { method: 'DELETE', token: other.token, status: 404 })
    await request(path, { method: 'PUT', token, status: 400, body: { quantity: 0 } })
    await request(path, { method: 'PUT', token, status: 409, body: { quantity: 5 } })
    await request(path, { method: 'PUT', token, body: { quantity: 1 } })
    await request(path, { method: 'DELETE', token })
    assert.deepEqual((await request('/api/cart', { token })).items, [])
  })

  await t.test('server pricing, durable pending checkout, and concurrent idempotent requests', async () => {
    await add(customer.token, productId, 2)
    const key = randomUUID()
    await checkout(customer.token, key, 400, { shippingAddress: address, total: 1 })
    const rawCheckout = () => fetch(base + '/api/orders', {
      method: 'POST', headers: { Authorization: 'Bearer ' + customer.token, 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ shippingAddress: address })
    })
    const responses = await Promise.all([rawCheckout(), rawCheckout()])
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 201])
    const [first, second] = await Promise.all(responses.map((response) => response.json()))
    orderId = first.order.id
    assert.equal(second.order.id, orderId)
    assert.equal(first.order.total_amount, '2500.52')
    assert.equal(first.order.order_status, 'PENDING')
    assert.equal((await checkout(customer.token, key, 200, {})).order.id, orderId)
    await checkout(customer.token, key, 409, { shippingAddress: { ...address, city: 'Pune' } })
    await request('/api/orders/' + orderId, { token: other.token, status: 404 })
    assert.equal((await request('/api/orders', { token: other.token })).orders.length, 0)
    assert.equal((await request('/api/cart', { token: customer.token })).items.length, 0)
  })

  async function stock(id) {
    const { rows: [item] } = await pool.query('SELECT available_quantity FROM inventory WHERE product_id=$1', [id])
    return item.available_quantity
  }
  const order = async (id, token = customer.token) => (await request('/api/orders/' + id, { token })).order

  await t.test('processing is transactionally safe under duplicate concurrent deliveries', async () => {
    const results = await Promise.all(Array.from({ length: 4 }, () => transaction((client) => processOrder(client, orderId))))
    assert.equal(results.filter((result) => result.changed).length, 1)
    assert.equal((await order(orderId)).order_status, 'CONFIRMED')
    assert.equal(await stock(productId), stockBefore - 2)
  })

  await t.test('concurrent orders for last units cannot oversell', async () => {
    await Promise.all([add(customer.token, productId, 2), add(other.token, productId, 2)])
    const [{ order: first }, { order: second }] = await Promise.all([
      checkout(customer.token, randomUUID()), checkout(other.token, randomUUID())
    ])
    const outcomes = await Promise.all([first.id, second.id].map((id) => transaction((client) => processOrder(client, id))))
    assert.deepEqual(outcomes.map(({ status }) => status).sort(), ['CONFIRMED', 'REJECTED'])
    assert.equal(await stock(productId), 0)
    assert.ok(['CONFIRMED', 'REJECTED'].includes((await order(second.id, other.token)).order_status))
  })

  await t.test('an order persists across worker process restarts', async () => {
    const worker = () => spawn(process.execPath, ['workers/local-order-worker/index.js'], {
      env: { ...process.env, ORDER_WORKER_INTERVAL_MS: '100', ORDER_PROCESSING_MODE: 'local' },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    async function stop(child) {
      if (child.exitCode !== null || child.signalCode !== null) return
      const exited = once(child, 'exit')
      child.kill()
      await exited
    }
    const firstWorker = worker()
    t.after(() => stop(firstWorker))
    const [startup] = await once(firstWorker.stdout, 'data')
    assert.match(String(startup), /order.worker_started/)
    await stop(firstWorker)
    await request('/api/admin/inventory/' + productId, {
      token: administrator.token, method: 'PUT', body: { quantity: 2 }
    })
    await add(customer.token, productId, 1)
    const placed = await checkout(customer.token, randomUUID())
    restartOrderId = placed.order.id
    assert.equal((await order(restartOrderId)).order_status, 'PENDING')
    const secondWorker = worker()
    t.after(() => stop(secondWorker))
    for (let attempt = 0; attempt < 50 && (await order(restartOrderId)).order_status === 'PENDING'; attempt++) await delay(100)
    await stop(secondWorker)
    assert.equal((await order(restartOrderId)).order_status, 'CONFIRMED')
    assert.equal(await stock(productId), 1)
  })

  await t.test('bounded retries and transaction rollback on a database processing error', async () => {
    await add(customer.token, productId, 1)
    const placed = await checkout(customer.token, randomUUID())
    const id = placed.order.id
    // Isolated DB only. Inject a transient failure after the inventory deduction.
    await pool.query(`
      CREATE OR REPLACE FUNCTION test_worker_failure() RETURNS trigger AS $$
      BEGIN
        IF NEW.order_status = 'CONFIRMED' AND OLD.order_status = 'PENDING' THEN
          RAISE EXCEPTION 'test-only transient processing fault' USING ERRCODE = '40001';
        END IF;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER test_worker_failure BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION test_worker_failure();
    `)
    try {
      for (let attempt = 1; attempt <= 5; attempt++) {
        const result = await processNextOrder()
        assert.equal(result.orderId, id)
        assert.equal(result.attempt, attempt)
        assert.equal(result.exhausted, attempt === 5)
        assert.equal(await stock(productId), 1)
        if (attempt < 5) {
          assert.equal(await processNextOrder(), null)
          await pool.query('UPDATE orders SET next_attempt_at=now() WHERE id=$1', [id])
        }
      }
      assert.equal(await processNextOrder(), null)
      assert.ok((await order(id)).processing_exhausted_at)
      assert.equal((await order(id)).order_status, 'PENDING')
    } finally {
      await pool.query('DROP TRIGGER test_worker_failure ON orders; DROP FUNCTION test_worker_failure()')
    }
  })

  await t.test('admin metrics, recent orders, and product retirement use persisted data', async () => {
    const token = administrator.token
    const { metrics, sales, recentOrders, lowStockProducts } = await request('/api/admin/dashboard', { token })
    assert.ok(metrics.products >= 30)
    assert.ok(metrics.customers >= 2)
    assert.equal(metrics.orders, metrics.pending + metrics.confirmed + metrics.rejected)
    const { rows: [aggregate] } = await pool.query("SELECT sum(total_amount)::text AS total FROM orders WHERE order_status='CONFIRMED'")
    assert.equal(metrics.sales, aggregate.total)
    assert.equal(sales.length, 7)
    assert.ok(recentOrders.some((entry) => entry.id === restartOrderId))
    assert.ok(lowStockProducts.every((entry) => entry.available_quantity <= 5))
    const { orders } = await request('/api/admin/orders?status=REJECTED', { token })
    assert.ok(orders.length && orders.every((entry) => entry.order_status === 'REJECTED'))
    await request('/api/products/' + productId, { method: 'DELETE', token })
    await request('/api/products/' + productId, { status: 404 })
    assert.equal((await request('/api/orders/' + orderId, { token: customer.token })).items[0].name, 'Integration Notebook ' + fresh)
  })
})
