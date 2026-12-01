import { createHash, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { USER_ROLES } from '../models/constants.js'

const objectIdPattern = /^[a-f\d]{24}$/i

const tokenDurationPattern = /^([1-9]\d*)(s|m|h|d)$/
const durationInMilliseconds = Object.freeze({ s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 })

export function durationToMilliseconds(duration) {
  const match = tokenDurationPattern.exec(duration)
  if (!match) throw new TypeError('Token expiry must be a positive integer duration.')
  const milliseconds = Number(match[1]) * durationInMilliseconds[match[2]]
  if (!Number.isSafeInteger(milliseconds)) throw new TypeError('Token expiry is too large.')
  return milliseconds
}

export function issueTokenPair(user, authConfig, { refreshExpiresAt } = {}) {
  const claims = { sub: String(user._id ?? user.id), role: user.role }
  const refreshClaims = { ...claims, tokenType: 'refresh', jti: randomUUID() }
  let refreshToken
  if (refreshExpiresAt === undefined) {
    refreshToken = jwt.sign(refreshClaims, authConfig.refreshTokenSecret, {
      algorithm: 'HS256', expiresIn: authConfig.refreshTokenExpiresIn,
    })
  } else {
    const expiresAt = Math.floor(refreshExpiresAt.getTime() / 1000)
    if (expiresAt <= Math.floor(Date.now() / 1000)) throw new TypeError('Refresh session has expired.')
    refreshToken = jwt.sign({ ...refreshClaims, exp: expiresAt }, authConfig.refreshTokenSecret, {
      algorithm: 'HS256',
    })
  }

  return {
    accessToken: jwt.sign({ ...claims, tokenType: 'access' }, authConfig.accessTokenSecret, {
      algorithm: 'HS256', expiresIn: authConfig.accessTokenExpiresIn,
    }),
    refreshToken,
  }
}

export function hashRefreshToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function verifyRefreshToken(token, authConfig) {
  const claims = jwt.verify(token, authConfig.refreshTokenSecret, { algorithms: ['HS256'] })
  if (!claims
    || claims.tokenType !== 'refresh'
    || typeof claims.sub !== 'string'
    || !objectIdPattern.test(claims.sub)
    || !USER_ROLES.includes(claims.role)
    || !Number.isInteger(claims.iat)
    || !Number.isInteger(claims.exp)) {
    throw new TypeError('Invalid refresh token.')
  }
  return claims
}

export function verifyAccessToken(token, authConfig) {
  const claims = jwt.verify(token, authConfig.accessTokenSecret, { algorithms: ['HS256'] })
  if (!claims
    || claims.tokenType !== 'access'
    || typeof claims.sub !== 'string'
    || !objectIdPattern.test(claims.sub)
    || !USER_ROLES.includes(claims.role)
    || !Number.isInteger(claims.iat)
    || !Number.isInteger(claims.exp)) {
    throw new TypeError('Invalid access token.')
  }
  return claims
}

export function getTokenExpiryDate(token) {
  const claims = jwt.decode(token)
  if (!claims || typeof claims.exp !== 'number') throw new TypeError('Token expiry is missing.')
  return new Date(claims.exp * 1000)
}

