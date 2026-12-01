import bcrypt from 'bcrypt'

const bcryptRounds = 12
const bcryptHashPattern = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/
const bcryptMaxPasswordBytes = 72

function assertPasswordInput(password) {
  if (typeof password !== 'string') {
    throw new TypeError('Password must be a string.')
  }

  if (password.length === 0) {
    throw new RangeError('Password must not be empty.')
  }

  if (Buffer.byteLength(password, 'utf8') > bcryptMaxPasswordBytes) {
    throw new RangeError('Password exceeds bcrypt’s 72-byte input limit.')
  }
}

export async function hashPassword(password) {
  assertPasswordInput(password)
  return bcrypt.hash(password, bcryptRounds)
}

export async function verifyPassword(password, passwordHash) {
  if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > bcryptMaxPasswordBytes) {
    return false
  }

  if (typeof passwordHash !== 'string' || !bcryptHashPattern.test(passwordHash)) {
    return false
  }

  return bcrypt.compare(password, passwordHash)
}
