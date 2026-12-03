import { readFileSync } from 'node:fs'
import pg from 'pg'
import { env } from '../config/env.js'
import { errorCode, log } from '../config/logger.js'

export const pool = new pg.Pool({
  host: env.DB_HOST, port: env.DB_PORT, database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASSWORD,
  ssl: env.DB_SSL_CA_FILE ? { ca: readFileSync(env.DB_SSL_CA_FILE, 'utf8'), rejectUnauthorized: true } : false,
  max: env.DB_POOL_MAX, connectionTimeoutMillis: 2500, idleTimeoutMillis: 10000, statement_timeout: 8000
})
pool.on('error', (error) => log('error', 'database.idle_connection_failed', { code: errorCode(error) }))
export async function transaction(work, database = pool) {
  const client = await database.connect()
  let discard
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try { await client.query('ROLLBACK') } catch (rollbackError) { discard = rollbackError }
    throw error
  } finally {
    client.release(discard)
  }
}
