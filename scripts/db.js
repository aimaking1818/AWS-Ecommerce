import { readdir, readFile } from 'node:fs/promises'
import { z } from 'zod'
import { pool, transaction } from '../backend/src/database/db.js'
import { errorCode, log } from '../backend/src/config/logger.js'
import { hashPassword } from '../backend/src/services/password.js'
import { catalogue } from '../database/seeds/catalogue.js'

const directory = new URL('../database/migrations/', import.meta.url)

async function migrate() {
  await transaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(552701)')
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
    const { rows } = await client.query('SELECT name FROM schema_migrations')
    const applied = new Set(rows.map(({ name }) => name))
    for (const name of (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort()) {
      if (applied.has(name)) continue
      await client.query(await readFile(new URL(name, directory), 'utf8'))
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name])
    }
  })
  log('info', 'database.migrations_complete')
}

async function seed() {
  const rawEmail = process.env.ADMIN_EMAIL
  const rawPassword = process.env.ADMIN_PASSWORD
  let admin
  if (rawEmail || rawPassword) {
    const schema = z.object({
      email: z.email().max(254).transform((value) => value.toLowerCase()),
      password: z.string().min(12).max(128),
      name: z.string().trim().min(1).max(100)
    })
    const result = schema.safeParse({ email: rawEmail?.trim(), password: rawPassword, name: process.env.ADMIN_NAME || 'CloudCommerce Admin' })
    if (!result.success) throw new Error('For admin seeding use a valid ADMIN_EMAIL and a password of 12–128 characters.')
    admin = { ...result.data, hash: await hashPassword(result.data.password) }
  }
  await transaction(async (client) => {
    for (const [category, info] of Object.entries(catalogue)) {
      const { rows: [group] } = await client.query(`
        INSERT INTO categories (name, description) VALUES ($1,$2)
        ON CONFLICT (name) DO UPDATE SET description=EXCLUDED.description RETURNING id
      `, [category, info.description])
      for (const [index, [name, description, price, image, featured = false]] of info.products.entries()) {
        const { rows: [product] } = await client.query(`
          INSERT INTO products (category_id, name, description, price, image_url, featured)
          VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (name) DO NOTHING RETURNING id
        `, [group.id, name, description, price, '/images/' + image + '.webp', featured])
        if (product) {
          await client.query('INSERT INTO inventory (product_id, available_quantity) VALUES ($1,$2)', [product.id, [18, 12, 10, 3, 0][index]])
        }
      }
    }
    if (admin) {
      const { rowCount } = await client.query(`
        INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,'admin')
        ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name, password_hash=EXCLUDED.password_hash, updated_at=now()
        WHERE users.role='admin'
      `, [admin.name, admin.email, admin.hash])
      if (!rowCount) throw new Error('Administrator email belongs to an existing customer.')
    }
  })
  log('info', 'database.seed_complete', { adminSeeded: Boolean(admin) })
}

try {
  if (process.argv[2] === 'migrate') await migrate()
  else if (process.argv[2] === 'seed') await seed()
  else throw new Error('Use migrate or seed.')
} catch (error) {
  log('error', 'database.setup_failed', { code: errorCode(error), reason: error.code ? undefined : error.message })
  process.exitCode = 1
} finally {
  await pool.end()
}
