import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager'

const secrets = new SecretsManagerClient({ maxAttempts: 3 })

async function readSecret(SecretId) {
  if (!SecretId) throw new Error('Missing runtime secret identifier')
  const response = await secrets.send(new GetSecretValueCommand({ SecretId }), {
    abortSignal: AbortSignal.timeout(5000)
  })
  return response.SecretString
}

export async function loadRuntimeSecrets({ lambda = false, migration = false } = {}) {
  const database = JSON.parse(await readSecret(migration ? process.env.MIGRATION_SECRET_ARN : process.env.DATABASE_SECRET_ARN))
  if (!database.username || !database.password) throw new Error('Database credentials are incomplete')
  process.env.DB_USER = database.username
  process.env.DB_PASSWORD = database.password
  // Lambda performs no JWT operations. The legacy env schema still requires this setting.
  if (migration && process.env.ADMIN_SECRET_ARN) {
    const admin = JSON.parse(await readSecret(process.env.ADMIN_SECRET_ARN))
    process.env.ADMIN_EMAIL = admin.email
    process.env.ADMIN_PASSWORD = admin.password
  }
  process.env.JWT_SECRET = (lambda || migration) ? 'unused-by-non-api-cloudcommerce-runtime' : await readSecret(process.env.JWT_SECRET_ARN)
}
