export const EXPENSE_STATUSES = [
  'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'CANCELLED',
]

export function formatExpenseStatus(status = '') {
  return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Unknown'
}

export function formatExpenseAmount(amountMinor, currency) {
  if (!Number.isSafeInteger(amountMinor) || typeof currency !== 'string') return '—'
  try {
    const options = new Intl.NumberFormat(undefined, { style: 'currency', currency }).resolvedOptions()
    const majorAmount = amountMinor / (10 ** options.maximumFractionDigits)
    return new Intl.NumberFormat(undefined, {
      style: 'currency', currency,
      minimumFractionDigits: options.minimumFractionDigits,
      maximumFractionDigits: options.maximumFractionDigits,
    }).format(majorAmount)
  } catch {
    return `${currency} ${amountMinor}`
  }
}

export function formatExpenseDate(value, { dateStyle = 'medium' } = {}) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle }).format(date)
}

export function expenseCategoryName(category) {
  if (category && typeof category === 'object') return category.name || 'Uncategorized'
  return category ? 'Category' : 'Uncategorized'
}
