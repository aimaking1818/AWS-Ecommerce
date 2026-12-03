import { pool } from '../../backend/src/database/db.js'
import { dispatchOrder } from '../../backend/src/aws/dispatch.js'

try {
  const [operation, id] = process.argv.slice(3)
  if (operation === 'retry-reviewed' && /^\d{1,10}$/.test(id ?? '')) {
    const { rowCount } = await pool.query(`
      UPDATE orders SET aws_dispatch_started_at=NULL WHERE id=$1 AND aws_dispatch_required
        AND aws_dispatch_started_at < now() - interval '7 minutes' AND aws_enqueued_at IS NULL
        AND order_status='PENDING'
    `, [id])
    if (rowCount !== 1) throw new Error('Order is not eligible for reviewed retry.')
    if (await dispatchOrder(id)) console.log(JSON.stringify({ event: 'order.reconciled', orderId: id }))
  } else {
    if (operation) throw new Error('Use reconcile or reconcile retry-reviewed <orderId>.')
    const { rows } = await pool.query(`
      SELECT id FROM orders WHERE aws_dispatch_required AND aws_enqueued_at IS NULL AND aws_dispatch_started_at IS NULL AND order_status='PENDING'
      ORDER BY id LIMIT 100
    `)
    for (const { id } of rows) {
      try {
        if (await dispatchOrder(id)) console.log(JSON.stringify({ event: 'order.reconciled', orderId: id }))
      } catch (error) {
        console.error(JSON.stringify({ event: 'order.dispatch_pending', orderId: id, code: error.code || error.name }))
        process.exitCode = 1
      }
    }
  }
} finally {
  await pool.end()
}
