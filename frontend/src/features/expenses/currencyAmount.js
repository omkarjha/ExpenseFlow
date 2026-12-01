const supportedCurrencies = typeof Intl.supportedValuesOf === 'function'
  ? new Set(Intl.supportedValuesOf('currency'))
  : null

export function getMinorUnitDigits(currency) {
  const code = currency.trim().toUpperCase()
  if (!supportedCurrencies?.has(code)) throw new Error('Enter a supported ISO 4217 currency code.')
  return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits
}

export function parseMajorAmount(value, currency) {
  const digits = getMinorUnitDigits(currency)
  const normalized = value.trim()
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) throw new Error('Enter a valid positive amount.')
  const [whole, fraction = ''] = normalized.split('.')
  if (fraction.length > digits) throw new Error(`This currency allows at most ${digits} decimal place${digits === 1 ? '' : 's'}.`)
  const amount = BigInt(whole) * (10n ** BigInt(digits)) + BigInt((fraction + '0'.repeat(digits)).slice(0, digits) || '0')
  if (amount <= 0n) throw new Error('Amount must be greater than zero.')
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Amount is too large.')
  return Number(amount)
}

export function minorToMajorInput(amountMinor, currency) {
  const digits = getMinorUnitDigits(currency)
  return (amountMinor / (10 ** digits)).toFixed(digits)
}

export function isFutureExpenseDate(value, now = new Date()) {
  if (!value) return false
  const [year, month, day] = value.split('-').map(Number)
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return !year || !month || !day || value > today
}
