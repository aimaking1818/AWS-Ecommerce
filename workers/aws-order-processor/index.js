import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { errorCode, log } from '../../backend/src/config/logger.js'
import { loadRuntimeSecrets } from '../../backend/src/aws/secrets.js'
import { processOrder } from '../../shared/order-processing/processor.js'

const sns = new SNSClient({ maxAttempts: 2 })
let database

async function processMessage(message, transaction, publish) {
  if (message.eventType !== 'ORDER_CREATED' || !/^\d{1,18}$/.test(String(message.orderId))) {
    throw new Error('InvalidOrderEvent')
  }
  const orderId = message.orderId
  await transaction(async (client) => {
    const { rows: [order] } = await client.query(`
      SELECT id FROM orders WHERE id=$1 AND correlation_id=$2 AND aws_dispatch_required FOR UPDATE
    `, [orderId, message.correlationId])
    if (!order) throw new Error('UnknownOrderEvent')
    // Receiving a message is evidence of enqueue even if the publisher crashed after SendMessage.
    await client.query('UPDATE orders SET aws_enqueued_at=COALESCE(aws_enqueued_at,now()) WHERE id=$1', [orderId])
  })
  const { status } = await transaction((client) => processOrder(client, orderId))
  if (!['CONFIRMED', 'REJECTED'].includes(status)) return
  try {
    await transaction(async (client) => {
      const { rowCount } = await client.query('SELECT id FROM orders WHERE id=$1 AND aws_notified_at IS NULL FOR UPDATE', [orderId])
      if (!rowCount) return
      await publish(new PublishCommand({
        TopicArn: process.env.ORDER_TOPIC_ARN,
        Message: JSON.stringify({ orderId, status, timestamp: new Date().toISOString() })
      }), { abortSignal: AbortSignal.timeout(4000) })
      await client.query('UPDATE orders SET aws_notified_at=now() WHERE id=$1', [orderId])
    })
  } catch (error) {
    log('error', 'order.notification_failed', { orderId, correlationId: message.correlationId, code: errorCode(error) })
    throw error
  }
  log('info', 'order.processed', { orderId, correlationId: message.correlationId, status })
}

async function getDatabase() {
  if (!database) {
    await loadRuntimeSecrets({ lambda: true })
    database = await import('../../backend/src/database/db.js')
  }
  return database
}

export function createHandler(connect, publish) {
  return async (event, context) => {
    context.callbackWaitsForEmptyEventLoop = false
    const { transaction } = await connect()
    const batchItemFailures = []
    for (const record of event.Records) {
      let message
      try {
        if (context.getRemainingTimeInMillis() < 14000) throw new Error('InsufficientTime')
        message = JSON.parse(record.body)
        await processMessage(message, transaction, publish)
      } catch (error) {
        const orderId = /^\d{1,10}$/.test(String(message?.orderId)) ? message.orderId : undefined
        log('error', 'order.message_failed', { messageId: record.messageId, orderId, code: errorCode(error) })
        batchItemFailures.push({ itemIdentifier: record.messageId })
      }
    }
    return { batchItemFailures }
  }
}

export const handler = createHandler(getDatabase, (command, options) => sns.send(command, options))
