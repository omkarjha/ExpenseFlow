import ApiError from '../utils/ApiError.js'

export function createRateLimit({ limit = 10, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
  const attempts = new Map()
  return (request, _response, next) => {
    const key = request.ip ?? request.socket?.remoteAddress ?? 'unknown'
    const timestamp = now()
    for (const [address, entry] of attempts) {
      if (entry.resetAt <= timestamp) attempts.delete(address)
    }
    const current = attempts.get(key)
    if (!current || current.resetAt <= timestamp) {
      attempts.set(key, { count: 1, resetAt: timestamp + windowMs })
      return next()
    }
    if (attempts.size >= 10_000) {
      return next(new ApiError(429, 'RATE_LIMITED', 'Too many registration attempts. Try again later.'))
    }
    if (current.count >= limit) {
      return next(new ApiError(429, 'RATE_LIMITED', 'Too many registration attempts. Try again later.'))
    }
    current.count += 1
    return next()
  }
}
