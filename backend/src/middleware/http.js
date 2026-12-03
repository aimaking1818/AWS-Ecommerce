import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { errorCode, log } from '../config/logger.js'
import { pool } from '../database/db.js'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export function validate(schema, value) {
  const result = schema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new HttpError(400, 'Invalid ' + (issue.path.join('.') || 'request data') + '.')
  }
  return result.data
}
export const idSchema = z.string().regex(/^[1-9][0-9]{0,9}$/).transform(Number).pipe(z.number().int().max(2147483647))
export function trace(req, res, next) {
  req.requestId = randomUUID()
  res.set('X-Request-Id', req.requestId)
  const started = Date.now()
  res.on('finish', () => log('info', 'http.request', {
    requestId: req.requestId, method: req.method, route: req.route?.path || 'unmatched', status: res.statusCode, durationMs: Date.now() - started
  }))
  next()
}
export function sign(user) {
  return jwt.sign({}, env.JWT_SECRET, { algorithm: 'HS256', subject: String(user.id), issuer: 'cloudcommerce', audience: 'cloudcommerce-web', expiresIn: '2h' })
}
export async function authenticate(req, _res, next) {
  const bearer = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!bearer) throw new HttpError(401, 'Sign in to continue.')
  let payload
  try { payload = jwt.verify(bearer, env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'cloudcommerce', audience: 'cloudcommerce-web' }) }
  catch { throw new HttpError(401, 'Your session has expired. Sign in again.') }
  const parsed = idSchema.safeParse(payload.sub)
  if (!parsed.success) throw new HttpError(401, 'Invalid session.')
  const { rows: [user] } = await pool.query('SELECT id,name,email,role FROM users WHERE id=$1', [parsed.data])
  if (!user) throw new HttpError(401, 'Account is unavailable.')
  req.user = user
  next()
}
export function adminOnly(req, _res, next) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Administrator access required.')
  next()
}
export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error)
  let status = error.status || 500
  let message = error instanceof HttpError ? error.message : 'Something went wrong. Please try again.'
  const code = errorCode(error)
  if (error.type === 'entity.parse.failed') message = 'Invalid JSON body.'
  if (error.type === 'entity.too.large') message = 'Request body is too large.'
  if (code === '23505') { status = 409; message = 'A record with that value already exists.' }
  if (['ECONNREFUSED', 'ECONNRESET', '57P01', '57014', '53300'].includes(code)) {
    status = 503
    message = 'Service temporarily unavailable. Please try again.'
  }
  if (status >= 500) log('error', 'http.request_failed', { requestId: req.requestId, code, status })
  res.status(status).json({ error: message, requestId: req.requestId })
}
