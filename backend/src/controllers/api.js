import { dispatchOrder } from '../aws/dispatch.js'
import { env } from '../config/env.js'
import { z } from 'zod'
import { HttpError, idSchema, sign, validate } from '../middleware/http.js'
import { errorCode, log } from '../config/logger.js'
import * as auth from '../services/auth.js'
import * as products from '../services/products.js'
import * as cart from '../services/cart.js'
import * as orders from '../services/orders.js'
import * as admin from '../services/admin.js'

const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
const credentials = z.object({ email, password: z.string().min(1).max(128) }).strict()
const registration = credentials.extend({ name: z.string().trim().min(1).max(100), password: z.string().min(10).max(128) })
const validId = z.number().int().positive().max(2147483647)
const quantity = z.number().int().min(1).max(99)
const productPrice = z.union([z.number(), z.string()]).transform(String)
  .pipe(z.string().regex(/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/)).refine((value) => Number(value) > 0)
const priceFilter = z.string().regex(/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/).optional()
const search = z.object({
  q: z.string().trim().max(100).optional(), category: z.string().trim().max(80).optional(),
  minPrice: priceFilter, maxPrice: priceFilter,
  sort: z.enum(['featured', 'popular', 'newest', 'price-asc', 'price-desc']).default('newest'),
  limit: z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().int().min(1).max(250)).default(250)
}).refine((value) => !value.minPrice || !value.maxPrice || Number(value.minPrice) <= Number(value.maxPrice), { path: ['maxPrice'] })
const product = z.object({
  name: z.string().trim().min(1).max(120), description: z.string().trim().min(1).max(2000), price: productPrice,
  category: z.string().trim().min(1).max(80), isActive: z.boolean().default(true),
  imageUrl: z.string().trim().max(500).refine((value) => {
    if (/^\/images\/[\w-]+\.(webp|png|jpg|jpeg)$/i.test(value)) return true
    try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password } catch { return false }
  })
}).strict()
const shippingAddress = z.object({
  recipient: z.string().trim().min(1).max(100), line1: z.string().trim().min(1).max(150),
  city: z.string().trim().min(1).max(80), state: z.string().trim().min(1).max(80),
  postalCode: z.string().trim().regex(/^\d{6}$/)
}).strict()
const stockQuantity = z.number().int().min(0).max(1000000)
const id = (req) => validate(idSchema, req.params.id)

export async function register(req, res) {
  const user = await auth.register(validate(registration, req.body))
  res.status(201).json({ user, token: sign(user) })
}
export async function login(req, res) {
  const user = await auth.login(validate(credentials, req.body))
  res.json({ user, token: sign(user) })
}
export function me(req, res) { res.json({ user: req.user }) }
export async function catalogue(req, res) { res.json({ products: await products.listProducts(validate(search, req.query)) }) }
export async function getProduct(req, res) { res.json({ product: await products.getProduct(id(req)) }) }
export async function addProduct(req, res) { res.status(201).json({ product: await products.saveProduct(validate(product, req.body)) }) }
export async function updateProduct(req, res) { res.json({ product: await products.saveProduct(validate(product, req.body), id(req)) }) }
export async function deleteProduct(req, res) {
  await products.retireProduct(id(req))
  res.json({ retired: true })
}
export async function getCart(req, res) { res.json(await cart.getCart(req.user.id)) }
export async function addCart(req, res) {
  const input = validate(z.object({ productId: validId, quantity }).strict(), req.body)
  res.status(201).json({ item: await cart.addItem(req.user.id, input.productId, input.quantity) })
}
export async function updateCart(req, res) {
  const input = validate(z.object({ quantity }).strict(), req.body)
  res.json({ item: await cart.changeItem(req.user.id, id(req), input.quantity) })
}
export async function deleteCart(req, res) {
  await cart.removeItem(req.user.id, id(req))
  res.json({ removed: true })
}
export async function checkout(req, res) {
  const aws = env.ORDER_PROCESSING_MODE === 'aws'
  if (env.ORDER_PROCESSING_MODE === 'disabled' || (aws && (env.CHECKOUT_ENABLED !== 'true' || !env.ORDER_QUEUE_URL))) {
    throw new HttpError(503, 'Checkout is temporarily unavailable.')
  }
  const input = validate(z.object({
    shippingAddress: shippingAddress.optional(),
    idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,128}$/).optional()
  }).strict(), req.body)
  const header = req.get('Idempotency-Key')
  if (header && input.idempotencyKey && header !== input.idempotencyKey) throw new HttpError(400, 'Checkout keys must match.')
  const key = validate(z.object({ idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,128}$/) }), { idempotencyKey: header || input.idempotencyKey }).idempotencyKey
  const { order, created, correlationId } = await orders.createOrder(req.user.id, key, input.shippingAddress, aws)
  if (created) log('info', 'order.created', { requestId: req.requestId, orderId: order.id, correlationId })
  if (aws) {
    try {
      await dispatchOrder(order.id)
    } catch (error) {
      log('warn', 'order.dispatch_pending', { orderId: order.id, code: errorCode(error) })
    }
  }
  res.status(created ? 201 : 200).json({ order })
}
export async function orderList(req, res) { res.json({ orders: await orders.listOrders(req.user.id) }) }
export async function orderDetail(req, res) { res.json(await orders.getOrder(req.user.id, id(req))) }
export async function dashboard(_req, res) { res.json(await admin.dashboard()) }
export async function adminOrderList(req, res) {
  const { status } = validate(z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'REJECTED']).optional() }), req.query)
  res.json({ orders: await admin.adminOrders(status) })
}
export async function inventory(_req, res) { res.json({ products: await products.listInventory() }) }
export async function updateInventory(req, res) {
  const input = validate(z.object({ quantity: stockQuantity, expectedQuantity: stockQuantity.optional() }).strict(), req.body)
  res.json({ inventory: await products.setInventory(id(req), input.quantity, input.expectedQuantity) })
}
