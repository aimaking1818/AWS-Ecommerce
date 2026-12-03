import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { env } from './config/env.js'
import { errorCode, log } from './config/logger.js'
import { pool } from './database/db.js'
import { handleError, HttpError, trace } from './middleware/http.js'
import router from './routes/index.js'

export const app = express()
app.disable('x-powered-by')
app.set('trust proxy', env.TRUST_PROXY_HOPS)
app.use(trace, helmet({ strictTransportSecurity: env.NODE_ENV === 'production' ? undefined : false }))
app.get('/health', (_req, res) => res.json({ status: 'ok' }))
app.get('/ready', async (req, res) => {
  try {
    const { rows: [state] } = await pool.query(`
      SELECT to_regclass('users') IS NOT NULL AND to_regclass('products') IS NOT NULL
        AND to_regclass('orders') IS NOT NULL AND to_regclass('inventory') IS NOT NULL
        AND to_regclass('order_items') IS NOT NULL AND to_regclass('cart_items') IS NOT NULL
        AND to_regclass('categories') IS NOT NULL
        AND EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='orders' AND column_name='aws_dispatch_required') AS migrated
    `)
    if (!state.migrated) return res.status(503).json({ status: 'unavailable' })
    res.json({ status: 'ready' })
  } catch (error) {
    log('warn', 'http.not_ready', { requestId: req.requestId, code: errorCode(error) })
    res.status(503).json({ status: 'unavailable' })
  }
})
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
app.use('/api', cors({ origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean) }))
app.use('/api', rateLimit({
  windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Too many requests. Try again shortly.', requestId: req.requestId })
}))
app.use('/api', express.json({ limit: '24kb' }), router)
app.use((_req, _res, next) => next(new HttpError(404, 'Endpoint not found.')))
app.use(handleError)
