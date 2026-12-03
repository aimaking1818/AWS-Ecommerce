import { loadRuntimeSecrets } from './secrets.js'

try {
  const operation = process.argv[2]
  const migration = operation === 'migrate' || operation === 'seed'
  await loadRuntimeSecrets({ migration })
  if (migration) await import('../../../scripts/db.js')
  else if (operation === 'reconcile') await import('../../../scripts/aws/reconcile.js')
  else await import('../server.js')
} catch (error) {
  console.error(JSON.stringify({ event: 'runtime.start_failed', code: error.name }))
  process.exitCode = 1
}
