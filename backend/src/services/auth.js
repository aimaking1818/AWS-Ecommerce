import { HttpError } from '../middleware/http.js'
import { pool } from '../database/db.js'
import { hashPassword, verifyPassword } from './password.js'

const dummyHash = await hashPassword('timing-equalizer-' + crypto.randomUUID())
export async function register({ name, email, password }) {
  const hash = await hashPassword(password)
  const { rows: [user] } = await pool.query(`
    INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3)
    RETURNING id,name,email,role
  `, [name, email, hash])
  return user
}
export async function login({ email, password }) {
  const { rows: [record] } = await pool.query('SELECT id,name,email,role,password_hash FROM users WHERE email=$1', [email])
  const valid = await verifyPassword(password, record?.password_hash || dummyHash)
  if (!record || !valid) throw new HttpError(401, 'Email or password is incorrect.')
  const { id, name, role } = record
  return { id, name, email: record.email, role }
}
