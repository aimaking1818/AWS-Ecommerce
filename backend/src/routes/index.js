import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { adminOnly, authenticate } from '../middleware/http.js'
import * as api from '../controllers/api.js'

const router = Router()
const authLimit = rateLimit({
  windowMs: 15 * 60_000, limit: 25, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Too many sign-in attempts. Try again later.', requestId: req.requestId })
})
router.post('/auth/register', authLimit, api.register)
router.post('/auth/login', authLimit, api.login)
router.get('/auth/me', authenticate, api.me)
router.get('/products', api.catalogue)
router.get('/products/:id', api.getProduct)
router.post('/products', authenticate, adminOnly, api.addProduct)
router.put('/products/:id', authenticate, adminOnly, api.updateProduct)
router.delete('/products/:id', authenticate, adminOnly, api.deleteProduct)
router.use('/cart', authenticate)
router.get('/cart', api.getCart)
router.post('/cart', api.addCart)
router.put('/cart/:id', api.updateCart)
router.delete('/cart/:id', api.deleteCart)
router.use('/orders', authenticate)
router.post('/orders', api.checkout)
router.get('/orders', api.orderList)
router.get('/orders/:id', api.orderDetail)
router.use('/admin', authenticate, adminOnly)
router.get('/admin/dashboard', api.dashboard)
router.get('/admin/orders', api.adminOrderList)
router.get('/admin/inventory', api.inventory)
router.put('/admin/inventory/:id', api.updateInventory)
export default router
