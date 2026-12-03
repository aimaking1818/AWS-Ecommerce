import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs'
import { env } from '../config/env.js'
import { transaction } from '../database/db.js'

const sqs = new SQSClient({ maxAttempts: 3 })

export async function dispatchOrder(orderId, send = (command, options) => sqs.send(command, options)) {
  if (env.ORDER_PROCESSING_MODE !== 'aws' || !env.ORDER_QUEUE_URL) throw new Error('AWS dispatch is unconfigured.')
  const order = await transaction(async (client) => {
    const { rows: [candidate] } = await client.query(`
      UPDATE orders SET aws_dispatch_started_at=now()
      WHERE id=$1 AND aws_dispatch_required AND aws_dispatch_started_at IS NULL
        AND aws_enqueued_at IS NULL AND order_status='PENDING'
      RETURNING id, correlation_id, created_at, aws_dispatch_started_at::text AS attempt
    `, [orderId])
    return candidate
  })
  if (!order) return false

  try {
    await send(new SendMessageCommand({
      QueueUrl: env.ORDER_QUEUE_URL,
      MessageBody: JSON.stringify({
        orderId: order.id, correlationId: order.correlation_id,
        eventType: 'ORDER_CREATED', timestamp: order.created_at
      })
    }), { abortSignal: AbortSignal.timeout(4000) })
  } catch (error) {
    // Only a definitive first-attempt rejection proves there was no previous successful send.
    const metadata = error.$metadata
    if (metadata?.attempts === 1 && [400, 401, 403, 404, 429].includes(metadata.httpStatusCode)) {
      await transaction((client) => client.query(`
        UPDATE orders SET aws_dispatch_started_at=NULL
        WHERE id=$1 AND aws_dispatch_started_at=$2 AND aws_enqueued_at IS NULL
      `, [order.id, order.attempt]))
    }
    throw error
  }
  await transaction((client) => client.query(
    'UPDATE orders SET aws_enqueued_at=COALESCE(aws_enqueued_at,now()) WHERE id=$1', [order.id]
  ))
  return true
}
