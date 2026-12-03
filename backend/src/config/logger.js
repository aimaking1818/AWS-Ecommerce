export function log(level, event, fields = {}) {
  const entry = JSON.stringify({ timestamp: new Date().toISOString(), level, service: process.env.AWS_LAMBDA_FUNCTION_NAME ? "order-processor" : "backend", event, ...fields })
  if (level === 'error' || level === 'warn') console.error(entry)
  else console.log(entry)
}

export const errorCode = (error) => typeof error?.code === 'string' && /^[\w]+$/.test(error.code) ? error.code : 'INTERNAL_ERROR'
