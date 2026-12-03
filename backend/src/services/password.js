import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const options = { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 }
export async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await derive(password, salt, 64, options)
  return `scrypt:${salt.toString('hex')}:${key.toString('hex')}`
}
export async function verifyPassword(password, stored) {
  const [algorithm, salt, key] = stored.split(':')
  if (algorithm !== 'scrypt' || !/^[0-9a-f]{32}$/.test(salt) || !/^[0-9a-f]{128}$/.test(key)) return false
  const candidate = await derive(password, Buffer.from(salt, 'hex'), 64, options)
  return timingSafeEqual(candidate, Buffer.from(key, 'hex'))
}
