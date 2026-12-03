import { setTimeout as delay } from 'node:timers/promises'

const origin = new URL(process.env.LOAD_ORIGIN ?? 'http://127.0.0.1:3000')
if (!['127.0.0.1', '[::1]'].includes(origin.hostname) || origin.protocol !== 'http:') {
  throw new Error('Only an isolated loopback HTTP target is supported.')
}
const users = Number(process.env.LOAD_USERS ?? 10)
const seconds = Number(process.env.LOAD_SECONDS ?? 10)
if (![10, 25, 50].includes(users) || !Number.isInteger(seconds) || seconds < 1 || seconds > 30) {
  throw new Error('Select 10, 25 or 50 virtual users and 1–30 seconds.')
}
const paths = ['/health', '/api/products?limit=5', '/api/products/1']
if (process.env.LOAD_SYNTHETIC_TOKEN) paths.push('/api/orders')
const deadline = performance.now() + seconds * 1000
const durations = []
const responses = {}
let errors = 0
await Promise.all(Array.from({ length: users }, async (_, index) => {
  await delay(index * 25)
  let round = index
  while (performance.now() < deadline) {
    const path = paths[round++ % paths.length]
    const start = performance.now()
    try {
      const response = await fetch(new URL(path, origin.origin), {
        redirect: 'error',
        signal: AbortSignal.timeout(2500),
        headers: path === '/api/orders' ? { Authorization: 'Bearer ' + process.env.LOAD_SYNTHETIC_TOKEN } : {}
      })
      await response.arrayBuffer()
      responses[response.status] = (responses[response.status] ?? 0) + 1
      if (!response.ok) errors++
    } catch {
      errors++
    }
    durations.push(performance.now() - start)
    // Limit the aggregate request rate to comfortably below the local API limiter.
    await delay(Math.max(0, 250 * users - (performance.now() - start)))
  }
}))
durations.sort((a, b) => a - b)
const percentile = (p) => Number((durations[Math.max(0, Math.ceil(p * durations.length) - 1)] ?? 0).toFixed(2))
console.log(JSON.stringify({ users, seconds, requests: durations.length, errors, responses, p50Ms: percentile(.5), p95Ms: percentile(.95) }))
if (errors || !durations.length) process.exitCode = 1
