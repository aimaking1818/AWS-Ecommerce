import { transaction } from '../../backend/src/database/db.js'
import { errorCode, log } from '../../backend/src/config/logger.js'
import { processLockedOrder } from '../../shared/order-processing/processor.js'

const maxAttempts = 5
const retryableCodes = new Set(['40001', '40P01', '55P03', '57014', '53300'])
const knownPermanentSqlErrors = /^([23][2-5]|42)/

export async function processNextOrder(database) {
  const result = await transaction(async (client) => {
    const { rows: [order] } = await client.query(`
      SELECT id,order_status,correlation_id,processing_attempts,processing_exhausted_at
      FROM orders WHERE NOT aws_dispatch_required AND order_status='PENDING' AND processing_exhausted_at IS NULL AND next_attempt_at <= now()
      ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
    `)
    if (!order) return null
    const fields = { orderId: order.id, correlationId: order.correlation_id }
    await client.query('SAVEPOINT order_processing')
    try {
      const outcome = await processLockedOrder(client, order)
      return { ...fields, ...outcome }
    } catch (error) {
      // A lost connection also prevents this update. The transaction rolls back and the order stays pending.
      await client.query('ROLLBACK TO SAVEPOINT order_processing')
      const attempt = order.processing_attempts + 1
      const code = errorCode(error)
      const exhausted = attempt >= maxAttempts || (!retryableCodes.has(code) && knownPermanentSqlErrors.test(code))
      await client.query(`
        UPDATE orders SET processing_attempts=$2,
          next_attempt_at=now()+($3::int * interval '1 millisecond'),
          processing_exhausted_at=CASE WHEN $4 THEN now() ELSE NULL END,
          updated_at=now()
        WHERE id=$1
      `, [order.id, attempt, 1000 * 2 ** (attempt - 1), exhausted])
      return { ...fields, attempt, exhausted, code }
    }
  }, database)
  if (result?.changed) {
    log('info', 'order.processed', result)
    log('info', 'order.notification_simulated', { orderId: result.orderId, correlationId: result.correlationId, status: result.status })
  }
  if (result?.attempt) log(result.exhausted ? 'error' : 'warn', 'order.processing_failed', result)
  return result
}
