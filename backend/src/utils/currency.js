const currencyCodes = typeof Intl.supportedValuesOf === 'function'
  ? new Set(Intl.supportedValuesOf('currency'))
  : null

/**
 * Uses the runtime's ICU currency data rather than a copied, potentially stale
 * currency table. Runtime ICU updates can change which ISO codes are recognized.
 */
export function isSupportedCurrency(currency) {
  if (typeof currency !== 'string' || !currencyCodes) return false
  return currencyCodes.has(currency.trim().toUpperCase())
}

export function getCurrencyMinorUnitDigits(currency) {
  if (!isSupportedCurrency(currency)) {
    throw new RangeError('Currency must be a supported ISO 4217 currency code.')
  }

  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency: currency.trim().toUpperCase(),
  }).resolvedOptions().maximumFractionDigits
}

/**
 * Convert an exact decimal major-unit string to integer minor units.
 * Excess precision is rejected instead of rounded; strings avoid float errors.
 */
export function parseMajorAmountToMinorUnits(amount, currency) {
  if (typeof amount !== 'string' || !/^\d+(?:\.\d+)?$/.test(amount.trim())) {
    throw new TypeError('Amount must be a non-negative decimal string.')
  }

  const digits = getCurrencyMinorUnitDigits(currency)
  const [whole, fraction = ''] = amount.trim().split('.')
  if (fraction.length > digits) {
    throw new RangeError(`Amount exceeds the ${digits}-digit minor-unit precision for this currency.`)
  }

  const scale = 10n ** BigInt(digits)
  const minor = BigInt(whole) * scale
    + BigInt((fraction + '0'.repeat(digits)).slice(0, digits) || '0')

  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Amount must be a positive safe integer in minor units.')
  }

  return Number(minor)
}
