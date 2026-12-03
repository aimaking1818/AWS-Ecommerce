import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

dotenv.config({ path: process.env.CLOUDCOMMERCE_ENV_FILE || fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true })
const settings = z.object({
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_NAME: z.string().min(1).default('cloudcommerce'),
  DB_USER: z.string().min(1).default('cloudcommerce'),
  DB_PASSWORD: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  ORDER_PROCESSING_MODE: z.enum(['local', 'aws', 'disabled']).default(process.env.NODE_ENV === 'production' ? 'disabled' : 'local'),
  ORDER_QUEUE_URL: z.url().optional(),
  ORDER_TOPIC_ARN: z.string().min(1).optional(),
  CHECKOUT_ENABLED: z.enum(['true', 'false']).default('false'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(20).default(10),
  ORDER_WORKER_INTERVAL_MS: z.coerce.number().int().min(100).max(60000).default(2000),
  DB_SSL_CA_FILE: z.string().optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0)
}).safeParse(process.env)
if (!settings.success) {
  throw new Error('Invalid or missing settings: ' + settings.error.issues.map((issue) => issue.path.join('.')).join(', '))
}
export const env = settings.data
