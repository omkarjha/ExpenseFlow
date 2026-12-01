const accessSecretKey = 'ACCESS_TOKEN_SECRET'
const refreshSecretKey = 'REFRESH_TOKEN_SECRET'
const accessExpiryKey = 'ACCESS_TOKEN_EXPIRES_IN'
const refreshExpiryKey = 'REFRESH_TOKEN_EXPIRES_IN'
const durationPattern = /^([1-9]\d*)(s|m|h|d)$/

function isConfigured(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isSecureSecret(value) {
  return Buffer.byteLength(value, 'utf8') >= 32
    && !/replace[_ -]?with|your[_ -]?|placeholder|example/i.test(value)
}

function isValidExpiry(value) {
  const match = durationPattern.exec(value)
  return Boolean(match && Number.isSafeInteger(Number(match[1])))
}

export function validateAuthConfig(values, { required = false } = {}) {
  const keys = [accessSecretKey, refreshSecretKey, accessExpiryKey, refreshExpiryKey]
  const configuredValues = Object.fromEntries(keys.map((key) => [key, values[key]]))
  const anyConfigured = Object.values(configuredValues).some(isConfigured)

  if (!anyConfigured && !required) return null

  const errors = []
  for (const key of keys) {
    if (!isConfigured(values[key])) errors.push(`${key} is required when auth configuration is enabled.`)
  }

  if (isConfigured(values[accessSecretKey]) && !isSecureSecret(values[accessSecretKey])) {
    errors.push(`${accessSecretKey} must be a unique, non-placeholder secret of at least 32 bytes.`)
  }

  if (isConfigured(values[refreshSecretKey]) && !isSecureSecret(values[refreshSecretKey])) {
    errors.push(`${refreshSecretKey} must be a unique, non-placeholder secret of at least 32 bytes.`)
  }

  if (
    isConfigured(values[accessSecretKey])
    && isConfigured(values[refreshSecretKey])
    && values[accessSecretKey] === values[refreshSecretKey]
  ) {
    errors.push('Access and refresh token secrets must be different.')
  }

  if (isConfigured(values[accessExpiryKey]) && !isValidExpiry(values[accessExpiryKey])) {
    errors.push(`${accessExpiryKey} must be a positive duration using s, m, h, or d.`)
  }

  if (isConfigured(values[refreshExpiryKey]) && !isValidExpiry(values[refreshExpiryKey])) {
    errors.push(`${refreshExpiryKey} must be a positive duration using s, m, h, or d.`)
  }

  if (errors.length > 0) {
    throw new Error(`Invalid authentication configuration: ${errors.join(' ')}`)
  }

  return Object.freeze({
    accessTokenSecret: values[accessSecretKey],
    refreshTokenSecret: values[refreshSecretKey],
    accessTokenExpiresIn: values[accessExpiryKey],
    refreshTokenExpiresIn: values[refreshExpiryKey],
  })
}
