import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import Approval from '../models/Approval.js'
import AuditLog from '../models/AuditLog.js'
import Category from '../models/Category.js'
import Expense from '../models/Expense.js'
import { EXPENSE_STATUSES } from '../models/constants.js'
import User from '../models/User.js'
import { EXPENSE_TEXT_LIMITS } from '../models/Expense.js'
import { getCurrencyMinorUnitDigits, isSupportedCurrency, parseMajorAmountToMinorUnits } from '../utils/currency.js'

const ids = {
  employee: new mongoose.Types.ObjectId(),
  manager: new mongoose.Types.ObjectId(),
  category: new mongoose.Types.ObjectId(),
  expense: new mongoose.Types.ObjectId(),
}

async function hasInvalidPath(document, path) {
  try {
    await document.validate()
    return false
  } catch (error) {
    return Boolean(error.errors?.[path])
  }
}

test('User normalizes email and excludes passwordHash from serialization', async () => {
  const user = new User({
    name: ' Taylor Doe ',
    email: ' Taylor.Doe@Example.com ',
    passwordHash: 'private-hash',
    employeeId: 'E-204',
    role: 'EMPLOYEE',
    accountStatus: 'ACTIVE',
    manager: ids.manager,
  })

  await user.validate()
  assert.equal(user.email, 'taylor.doe@example.com')
  assert.equal(User.schema.path('passwordHash').options.select, false)
  assert.equal(user.toJSON().passwordHash, undefined)
  assert.equal(user.toObject().passwordHash, undefined)
  assert.equal(User.schema.path('manager').options.ref, 'User')
  assert.ok(User.schema.indexes().some(([keys, options]) => keys.email === 1 && options.unique))
})

test('User requires a recognized role and does not allow self-management', async () => {
  const invalidRole = new User({
    name: 'Taylor Doe',
    email: 'taylor@example.com',
    passwordHash: 'hash',
    employeeId: 'E-204',
    role: 'OWNER',
    accountStatus: 'ACTIVE',
  })
  assert.equal(await hasInvalidPath(invalidRole, 'role'), true)

  const selfManagedUser = new User({
    name: 'Taylor Doe',
    email: 'self@example.com',
    passwordHash: 'hash',
    employeeId: 'E-205',
    role: 'EMPLOYEE',
    accountStatus: 'ACTIVE',
  })
  selfManagedUser._id = ids.employee
  selfManagedUser.manager = ids.employee
  assert.equal(await hasInvalidPath(selfManagedUser, 'manager'), true)
})

test('Category normalizes code and declares a unique code index', async () => {
  const category = new Category({ name: 'Travel', code: ' travel ' })

  await category.validate()
  assert.equal(category.code, 'TRAVEL')
  assert.equal(category.isActive, true)
  assert.ok(Category.schema.indexes().some(([keys, options]) => keys.code === 1 && options.unique))
})

test('Expense requires valid integer minor units and a known status', async () => {
  const expenseData = {
    employee: ids.employee,
    assignedManager: ids.manager,
    category: ids.category,
    title: 'Rail fare',
    amountMinor: 1299,
    currency: 'usd',
    expenseDate: new Date('2026-04-10'),
  }
  const expense = new Expense(expenseData)

  await expense.validate()
  assert.equal(expense.amountMinor, 1299)
  assert.equal(expense.currency, 'USD')
  assert.equal(expense.status, 'DRAFT')

  for (const amountMinor of [0, -1, 12.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(
      await hasInvalidPath(new Expense({ ...expenseData, amountMinor }), 'amountMinor'),
      true,
      `amountMinor ${amountMinor} should be rejected`,
    )
  }

  assert.equal(await hasInvalidPath(new Expense({ ...expenseData, status: 'WAITING' }), 'status'), true)
  assert.deepEqual(EXPENSE_STATUSES, [
    'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'CANCELLED',
  ])
  for (const status of EXPENSE_STATUSES) {
    const withStatus = new Expense({ ...expenseData, status })
    await withStatus.validate()
    assert.equal(withStatus.status, status)
  }
  assert.equal(Expense.schema.path('employee').options.ref, 'User')
  assert.equal(Expense.schema.path('category').options.ref, 'Category')
})

test('Expense requires core fields while its optional fields remain optional', async () => {
  const minimal = new Expense({
    employee: ids.employee,
    category: ids.category,
    title: 'Transit',
    amountMinor: 250,
    currency: 'USD',
    expenseDate: new Date(),
  })
  await minimal.validate()
  assert.equal(minimal.assignedManager, null)
  assert.deepEqual(minimal.receipts, [])
  assert.equal(minimal.description, undefined)
  assert.equal(minimal.merchant, undefined)
  assert.equal(minimal.paymentReference, undefined)
  assert.equal(minimal.submittedAt, undefined)
  assert.equal(minimal.paidAt, undefined)
  assert.equal(minimal.paidBy, undefined)

  for (const path of ['employee', 'category', 'title', 'amountMinor', 'currency', 'expenseDate']) {
    const incomplete = minimal.toObject()
    delete incomplete[path]
    assert.equal(await hasInvalidPath(new Expense(incomplete), path), true, `${path} should be required`)
  }
})

test('Expense text fields enforce approved boundaries and trim values', async () => {
  const base = {
    employee: ids.employee,
    category: ids.category,
    amountMinor: 250,
    currency: 'USD',
    expenseDate: new Date(),
  }
  const atLimits = new Expense({
    ...base,
    title: 't'.repeat(EXPENSE_TEXT_LIMITS.title),
    description: 'd'.repeat(EXPENSE_TEXT_LIMITS.description),
    merchant: 'm'.repeat(EXPENSE_TEXT_LIMITS.merchant),
    paymentReference: `  ${'p'.repeat(EXPENSE_TEXT_LIMITS.paymentReference)}  `,
  })
  await atLimits.validate()
  assert.equal(atLimits.paymentReference.length, 100)

  for (const [path, limit] of Object.entries(EXPENSE_TEXT_LIMITS)) {
    assert.equal(
      await hasInvalidPath(new Expense({ ...base, title: 'ok', [path]: 'x'.repeat(limit + 1) }), path),
      true,
      `${path} should reject values beyond its limit`,
    )
  }
})

test('Expense validates ISO currencies, future dates, and payment references', async () => {
  const base = {
    employee: ids.employee,
    category: ids.category,
    title: 'Transit',
    amountMinor: 250,
    currency: 'usd',
    expenseDate: new Date(),
  }
  const valid = new Expense(base)
  await valid.validate()
  assert.equal(valid.currency, 'USD')

  assert.equal(await hasInvalidPath(new Expense({ ...base, currency: 'ZZZ' }), 'currency'), true)
  assert.equal(await hasInvalidPath(new Expense({ ...base, currency: 'US' }), 'currency'), true)

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
  assert.equal(await hasInvalidPath(new Expense({ ...base, expenseDate: tomorrow }), 'expenseDate'), true)
  assert.equal(await hasInvalidPath(new Expense({ ...base, expenseDate: new Date(Date.now() - 1000) }), 'expenseDate'), false)
  assert.equal(await hasInvalidPath(new Expense({ ...base, paymentReference: 'r'.repeat(101) }), 'paymentReference'), true)
  assert.equal(Expense.schema.path('paidBy').options.ref, 'User')
})

test('currency precision uses runtime Intl data and rejects excess fractional digits', () => {
  assert.equal(isSupportedCurrency('usd'), true)
  assert.equal(isSupportedCurrency('XXX'), false)
  assert.equal(getCurrencyMinorUnitDigits('USD'), 2)
  assert.equal(getCurrencyMinorUnitDigits('JPY'), 0)
  assert.equal(getCurrencyMinorUnitDigits('KWD'), 3)
  assert.equal(parseMajorAmountToMinorUnits('12.34', 'USD'), 1234)
  assert.equal(parseMajorAmountToMinorUnits('12', 'JPY'), 12)
  assert.equal(parseMajorAmountToMinorUnits('1.234', 'KWD'), 1234)
  assert.throws(() => parseMajorAmountToMinorUnits('12.50', 'JPY'), /precision/)
  assert.throws(() => parseMajorAmountToMinorUnits('1.234', 'USD'), /precision/)
  assert.throws(() => parseMajorAmountToMinorUnits('0.00', 'USD'), /positive safe integer/)
  assert.throws(() => parseMajorAmountToMinorUnits('1.00', 'ZZZ'), /ISO 4217/)
  assert.throws(() => parseMajorAmountToMinorUnits('90071992547409.92', 'USD'), /safe integer/)
})

test('Approval records reject updates, deletes, and saves after creation', async () => {
  await assert.rejects(
    Approval.updateOne({}, { comments: 'changed' }).exec(),
    /append-only/,
  )
  await assert.rejects(Approval.deleteMany({}).exec(), /append-only/)

  const approval = new Approval({
    expense: ids.expense,
    actor: ids.manager,
    action: 'APPROVE',
    previousStatus: 'UNDER_REVIEW',
    newStatus: 'APPROVED',
  })
  approval.isNew = false
  await assert.rejects(approval.save(), /append-only/)
})

test('Approval comments are optional, trimmed, and limited to 1000 characters', async () => {
  const base = {
    expense: ids.expense,
    actor: ids.manager,
    action: 'REJECT',
    previousStatus: 'UNDER_REVIEW',
    newStatus: 'REJECTED',
  }
  const optional = new Approval(base)
  await optional.validate()

  const boundary = new Approval({ ...base, comments: `  ${'r'.repeat(1000)}  ` })
  await boundary.validate()
  assert.equal(boundary.comments.length, 1000)

  assert.equal(await hasInvalidPath(new Approval({ ...base, comments: 'r'.repeat(1001) }), 'comments'), true)
  assert.equal(await hasInvalidPath(new Approval({ ...base, comments: '   ' }), 'comments'), false)
})

test('AuditLog validates references and rejects nested secret metadata keys', async () => {
  const validAudit = new AuditLog({
    actor: ids.manager,
    action: 'expense.reviewed',
    entityType: 'Expense',
    entityId: ids.expense,
    metadata: { source: 'manager-workspace' },
  })
  await validAudit.validate()
  assert.equal(AuditLog.schema.path('entityId').options.refPath, 'entityType')

  const unsafeAudit = new AuditLog({
    actor: ids.manager,
    action: 'expense.reviewed',
    entityType: 'Expense',
    entityId: ids.expense,
    metadata: { nested: { accessToken: 'test-only-marker' } },
  })
  assert.equal(await hasInvalidPath(unsafeAudit, 'metadata'), true)
})
