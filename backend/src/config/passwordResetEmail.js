const keys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM']

export function validatePasswordResetEmailConfig(values, { required = false } = {}) {
  const present = keys.filter((key) => typeof values[key] === 'string' && values[key].trim())
  if (present.length === 0 && !required) return null
  const missing = keys.filter((key) => !values[key]?.trim())
  const port = Number(values.SMTP_PORT)
  const errors = []
  if (missing.length) errors.push(`Missing required email settings: ${missing.join(', ')}.`)
  if (values.SMTP_PORT && (!Number.isInteger(port) || port < 1 || port > 65535)) errors.push('SMTP_PORT must be an integer between 1 and 65535.')
  if (values.SMTP_SECURE && !['true', 'false'].includes(values.SMTP_SECURE)) errors.push('SMTP_SECURE must be true or false.')
  if (values.SMTP_FROM && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.SMTP_FROM.trim())) errors.push('SMTP_FROM must be a valid email address.')
  if (errors.length) throw new Error(`Invalid password-reset email configuration: ${errors.join(' ')}`)

  return Object.freeze({
    host: values.SMTP_HOST.trim(),
    port,
    secure: values.SMTP_SECURE === 'true',
    auth: { user: values.SMTP_USER.trim(), pass: values.SMTP_PASSWORD },
    from: values.SMTP_FROM.trim(),
  })
}
