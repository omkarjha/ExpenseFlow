import { randomUUID } from 'node:crypto'
import User from '../models/User.js'
import RefreshSession from '../models/RefreshSession.js'
import { env } from '../config/env.js'
import { validateAuthConfig } from '../config/auth.js'
import { verifyPassword } from './password.service.js'
import { getTokenExpiryDate, hashRefreshToken, issueTokenPair, verifyRefreshToken } from './token.service.js'
import ApiError from '../utils/ApiError.js'

const invalidCredentials = () => new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.')
const invalidRefreshToken = () => new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.')

export function getRequiredAuthConfig() {
  try {
    return env.auth ?? validateAuthConfig(process.env, { required: true })
  } catch {
    throw new ApiError(503, 'AUTHENTICATION_UNAVAILABLE', 'Authentication is not configured.')
  }
}

export function serializeAuthUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    role: user.role,
  }
}

export async function login({ email, password }, {
  userModel = User,
  refreshSessionModel = RefreshSession,
  passwordVerifier = verifyPassword,
  authConfig = getRequiredAuthConfig(),
  tokenIssuer = issueTokenPair,
  familyIdFactory = randomUUID,
} = {}) {
  const normalizedEmail = email.trim().toLowerCase()
  const user = await userModel.findOne({ email: normalizedEmail }).select('+passwordHash')
  if (!user || user.accountStatus !== 'ACTIVE') throw invalidCredentials()

  const passwordMatches = await passwordVerifier(password, user.passwordHash)
  if (!passwordMatches) throw invalidCredentials()

  const tokens = tokenIssuer(user, authConfig)
  const familyId = familyIdFactory()
  await refreshSessionModel.create({
    user: user._id ?? user.id,
    familyId,
    tokenHash: hashRefreshToken(tokens.refreshToken),
    currentTokenCreatedAt: new Date(),
    expiresAt: getTokenExpiryDate(tokens.refreshToken),
    status: 'ACTIVE',
    rotatedTokens: [],
  })
  return {
    ...tokens,
    refreshExpiresAt: getTokenExpiryDate(tokens.refreshToken),
    user: serializeAuthUser(user),
  }
}

async function revokeFamily(session, refreshSessionModel, now = new Date()) {
  await refreshSessionModel.findOneAndUpdate(
    { _id: session._id, status: 'ACTIVE' },
    { $set: { status: 'REVOKED', revokedAt: now } },
    { new: true },
  )
}

export async function refresh(token, {
  userModel = User,
  refreshSessionModel = RefreshSession,
  authConfig = getRequiredAuthConfig(),
  tokenIssuer = issueTokenPair,
  now = new Date(),
} = {}) {
  let claims
  try {
    claims = verifyRefreshToken(token, authConfig)
  } catch {
    throw invalidRefreshToken()
  }

  const tokenHash = hashRefreshToken(token)
  const session = await refreshSessionModel.findOne({
    $or: [{ tokenHash }, { 'rotatedTokens.tokenHash': tokenHash }],
  })
  if (!session) throw invalidRefreshToken()

  const isCurrentToken = session.tokenHash === tokenHash
  if (!isCurrentToken) {
    await revokeFamily(session, refreshSessionModel, now)
    throw invalidRefreshToken()
  }
  if (session.status !== 'ACTIVE') throw invalidRefreshToken()
  if (session.expiresAt <= now) {
    await revokeFamily(session, refreshSessionModel, now)
    throw invalidRefreshToken()
  }

  if (String(session.user) !== claims.sub) {
    await revokeFamily(session, refreshSessionModel, now)
    throw invalidRefreshToken()
  }

  const user = await userModel.findById(claims.sub)
  if (!user || user.accountStatus !== 'ACTIVE' || String(user._id ?? user.id) !== claims.sub) {
    await revokeFamily(session, refreshSessionModel, now)
    throw invalidRefreshToken()
  }

  let tokens
  try {
    tokens = tokenIssuer(user, authConfig, { refreshExpiresAt: session.expiresAt })
  } catch {
    await revokeFamily(session, refreshSessionModel, now)
    throw invalidRefreshToken()
  }

  const replacementHash = hashRefreshToken(tokens.refreshToken)
  const rotated = await refreshSessionModel.findOneAndUpdate(
    { _id: session._id, tokenHash, status: 'ACTIVE', expiresAt: { $gt: now } },
    {
      $set: { tokenHash: replacementHash, currentTokenCreatedAt: now },
      $push: {
        rotatedTokens: {
          tokenHash,
          replacedByHash: replacementHash,
          createdAt: session.currentTokenCreatedAt,
          expiresAt: session.expiresAt,
          rotatedAt: now,
        },
      },
    },
    { new: true },
  )

  if (!rotated) {
    // This token was consumed by another concurrent request; revoke its whole family.
    await refreshSessionModel.findOneAndUpdate(
      { _id: session._id, status: 'ACTIVE', 'rotatedTokens.tokenHash': tokenHash },
      { $set: { status: 'REVOKED', revokedAt: now } },
      { new: true },
    )
    throw invalidRefreshToken()
  }

  return {
    ...tokens,
    refreshExpiresAt: getTokenExpiryDate(tokens.refreshToken),
    user: serializeAuthUser(user),
  }
}

export async function revokeRefreshToken(token, { refreshSessionModel = RefreshSession, now = new Date() } = {}) {
  if (typeof token !== 'string' || token.length === 0) return
  const tokenHash = hashRefreshToken(token)
  await refreshSessionModel.findOneAndUpdate(
    {
      status: 'ACTIVE',
      $or: [{ tokenHash }, { 'rotatedTokens.tokenHash': tokenHash }],
    },
    { $set: { status: 'REVOKED', revokedAt: now } },
    { new: true },
  )
}

export default { login, refresh, revokeRefreshToken, getRequiredAuthConfig, serializeAuthUser }
