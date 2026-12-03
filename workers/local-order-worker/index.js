import { setTimeout } from 'node:timers/promises'
import { env } from '../../backend/src/config/env.js'
import { errorCode, log } from '../../backend/src/config/logger.js'
import { pool } from '../../backend/src/database/db.js'
import { processNextOrder } from './run.js'

if (env.ORDER_PROCESSING_MODE === 'local') {
  const shutdown = new AbortController()
  const stop = () => shutdown.abort()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  log('info', 'order.worker_started', { intervalMs: env.ORDER_WORKER_INTERVAL_MS })
  let connectionFailures = 0
  while (!shutdown.signal.aborted) {
    try {
      for (let count = 0; count < 20 && !shutdown.signal.aborted; count++) {
        if (!await processNextOrder()) break
      }
      connectionFailures = 0
    } catch (error) {
      connectionFailures += 1
      log('error', 'order.worker_iteration_failed', { code: errorCode(error), consecutiveFailures: connectionFailures })
    }
    const delay = Math.min(60000, env.ORDER_WORKER_INTERVAL_MS * 2 ** Math.min(6, connectionFailures))
    await setTimeout(delay, null, { signal: shutdown.signal }).catch((error) => {
      if (error.name !== 'AbortError') throw error
    })
  }
  log('info', 'order.worker_stopped')
} else {
  log('info', 'order.worker_disabled')
}
await pool.end()
