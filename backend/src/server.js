import { app } from './app.js'
import { env } from './config/env.js'
import { errorCode, log } from './config/logger.js'
import { pool } from './database/db.js'

const server = app.listen(env.PORT, env.HOST, () => log('info', 'http.started', { host: env.HOST, port: env.PORT }))
server.on('error', async (error) => {
  log('error', 'http.start_failed', { code: errorCode(error) })
  process.exitCode = 1
  await pool.end()
})
function stop() {
  server.close(async () => {
    await pool.end()
    log('info', 'http.stopped')
  })
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
