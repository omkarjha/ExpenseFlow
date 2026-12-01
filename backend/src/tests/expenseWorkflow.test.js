import assert from 'node:assert/strict'
import test from 'node:test'
import { createExpenseService } from '../services/expense.service.js'

const employeeId = '000000000000000000000001'
const managerId = '000000000000000000000002'
const otherManagerId = '000000000000000000000003'
const categoryId = '100000000000000000000001'
const expenseId = '200000000000000000000001'
const transactionSession = { transaction: true }

function matches(doc, filter = {}) {
  if (!doc) return false
  if (filter.$and && !filter.$and.every((part) => matches(doc, part))) return false
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$and') return true
    if (value && typeof value === 'object' && '$ne' in value) return String(doc[key]) !== String(value.$ne)
    return String(doc[key]?._id ?? doc[key]) === String(value?._id ?? value)
  })
}

function query(resolve) {
  return {
    select() { return this },
    session() { return this },
    lean() { return this },
    async exec() { return resolve() },
  }
}

function setup({ status = 'DRAFT', managerId: initialManager = managerId, managerActive = true, managerRole = 'MANAGER', categoryActive = true, ownerId = employeeId } = {}) {
  let currentManager = initialManager
  const expense = {
    _id: expenseId,
    employee: ownerId,
    assignedManager: status === 'DRAFT' ? null : initialManager,
    category: categoryId,
    title: 'Taxi',
    amountMinor: 1200,
    currency: 'USD',
    expenseDate: new Date('2026-01-01'),
    status,
    submittedAt: null,
    receipts: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  }
  const approvals = []
  const audits = []
  const sessions = []
  const expenseModel = {
    findOne(filter) { return query(() => matches(expense, filter) ? { ...expense } : null) },
    findOneAndUpdate(filter, update, options) {
      return {
        lean() { return this },
        async exec() {
          if (!matches(expense, filter)) return null
          sessions.push(options.session)
          Object.assign(expense, update.$set)
          return { ...expense }
        },
      }
    },
  }
  const userModel = {
    findById(id) {
      return query(() => String(id) === employeeId ? { _id: employeeId, manager: currentManager } : null)
    },
    findOne(filter) {
      return query(() => String(filter._id) === currentManager && managerActive && filter.role === managerRole
        ? { _id: currentManager }
        : null)
    },
  }
  const categoryModel = {
    findOne(filter) { return query(() => String(filter._id) === categoryId && categoryActive ? { _id: categoryId } : null) },
  }
  const approvalModel = {
    async create(entries, options) { sessions.push(options.session); approvals.push(...entries); return entries },
  }
  const auditLogModel = {
    async create(entries, options) { sessions.push(options.session); audits.push(...entries); return entries },
  }
  const service = createExpenseService({
    expenseModel,
    userModel,
    categoryModel,
    approvalModel,
    auditLogModel,
    transactionRunner: (work) => work(transactionSession),
  })
  return { service, expense, approvals, audits, sessions, setManager: (value) => { currentManager = value } }
}

const employee = { id: employeeId, role: 'EMPLOYEE' }
const manager = { id: managerId, role: 'MANAGER' }

test('submission snapshots active current manager and records approval/audit under one transaction session', async () => {
  const { service, expense, approvals, audits, sessions } = setup()
  const result = await service.submit(expenseId, employee)

  assert.equal(result.status, 'SUBMITTED')
  assert.equal(expense.assignedManager, managerId)
  assert.ok(expense.submittedAt instanceof Date)
  assert.equal(approvals.length, 1)
  assert.deepEqual(approvals[0], {
    expense: expenseId,
    actor: employeeId,
    action: 'SUBMIT',
    previousStatus: 'DRAFT',
    newStatus: 'SUBMITTED',
  })
  assert.equal(audits[0].actor, employeeId)
  assert.deepEqual(audits[0].metadata, { previousStatus: 'DRAFT', newStatus: 'SUBMITTED' })
  assert.deepEqual(sessions, [transactionSession, transactionSession, transactionSession])
})

test('submission rejects missing or inactive/non-manager assignment and inactive category without changing draft', async () => {
  for (const options of [
    { managerId: null },
    { managerActive: false },
    { managerRole: 'EMPLOYEE' },
    { categoryActive: false },
  ]) {
    const { service, expense, approvals, audits } = setup(options)
    await assert.rejects(service.submit(expenseId, employee), (error) => error.statusCode === 409)
    assert.equal(expense.status, 'DRAFT')
    assert.equal(expense.submittedAt, null)
    assert.equal(approvals.length, 0)
    assert.equal(audits.length, 0)
  }
})

test('duplicate submission returns 409 and does not append duplicate history', async () => {
  const { service, approvals } = setup({ status: 'SUBMITTED' })
  await assert.rejects(service.submit(expenseId, employee), (error) => error.statusCode === 409)
  assert.equal(approvals.length, 0)
})

test('assigned manager starts review then approves with immutable transition history', async () => {
  const { service, expense, approvals, audits } = setup({ status: 'SUBMITTED' })
  const review = await service.startReview(expenseId, manager)
  assert.equal(review.status, 'UNDER_REVIEW')
  const approved = await service.approve(expenseId, 'Reviewed', manager)
  assert.equal(approved.status, 'APPROVED')
  assert.deepEqual(approvals.map(({ action, previousStatus, newStatus }) => ({ action, previousStatus, newStatus })), [
    { action: 'START_REVIEW', previousStatus: 'SUBMITTED', newStatus: 'UNDER_REVIEW' },
    { action: 'APPROVE', previousStatus: 'UNDER_REVIEW', newStatus: 'APPROVED' },
  ])
  assert.equal(audits.length, 2)
  assert.ok(audits.every((entry) => entry.actor === managerId))
  assert.equal(expense.status, 'APPROVED')
})

test('unassigned manager and self-review are denied without transitions', async () => {
  const { service, approvals, audits } = setup({ status: 'SUBMITTED' })
  await assert.rejects(service.startReview(expenseId, { id: otherManagerId, role: 'MANAGER' }), (error) => error.statusCode === 404)
  const selfReview = setup({ status: 'SUBMITTED', ownerId: managerId })
  await assert.rejects(selfReview.service.startReview(expenseId, manager), (error) => error.statusCode === 403)
  assert.equal(approvals.length, 0)
  assert.equal(audits.length, 0)
})

test('manager cannot approve before review; rejection requires bounded reason and records comments', async () => {
  const invalidState = setup({ status: 'SUBMITTED' })
  await assert.rejects(invalidState.service.approve(expenseId, undefined, manager), (error) => error.statusCode === 409)
  const underReview = setup({ status: 'UNDER_REVIEW' })
  await assert.rejects(underReview.service.reject(expenseId, undefined, manager), (error) => error.statusCode === 400)
  const reason = 'Please attach a clearer receipt.'
  const rejected = await underReview.service.reject(expenseId, reason, manager)
  assert.equal(rejected.status, 'REJECTED')
  assert.equal(underReview.approvals[0].comments, reason)
})

test('owner returns rejected expense to draft and resubmits with current manager while preserving old approvals', async () => {
  const state = setup({ status: 'REJECTED' })
  state.expense.assignedManager = managerId
  state.expense.submittedAt = new Date('2026-02-01')
  state.approvals.push({ action: 'REJECT', previousStatus: 'UNDER_REVIEW', newStatus: 'REJECTED' })

  const draft = await state.service.returnRejectedToDraft(expenseId, employee)
  assert.equal(draft.status, 'DRAFT')
  assert.equal(state.expense.assignedManager, null)
  assert.equal(state.expense.submittedAt, null)
  assert.equal(state.approvals.length, 2)
  assert.equal(state.approvals[0].action, 'REJECT')
  state.setManager(otherManagerId)

  const resubmitted = await state.service.submit(expenseId, employee)
  assert.equal(resubmitted.status, 'SUBMITTED')
  assert.equal(state.expense.assignedManager, otherManagerId)
  assert.equal(state.approvals.length, 3)
  assert.equal(state.approvals[2].action, 'SUBMIT')
})

test('employee cancels own draft or submitted expense and appends actor history', async () => {
  for (const status of ['DRAFT', 'SUBMITTED']) {
    const state = setup({ status })
    const cancelled = await state.service.cancel(expenseId, 'Duplicate claim', employee)
    assert.equal(cancelled.status, 'CANCELLED')
    assert.equal(state.approvals[0].actor, employeeId)
    assert.equal(state.approvals[0].previousStatus, status)
    assert.equal(state.approvals[0].newStatus, 'CANCELLED')
    assert.equal(state.approvals[0].comments, 'Duplicate claim')
    assert.equal(state.audits[0].actor, employeeId)
    assert.deepEqual(state.audits[0].metadata, { previousStatus: status, newStatus: 'CANCELLED' })
    assert.deepEqual(state.sessions, [transactionSession, transactionSession, transactionSession])
  }
})

test('cancellation rejects review-or-later, other owners, and non-employee roles', async () => {
  for (const status of ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'CANCELLED']) {
    const state = setup({ status })
    await assert.rejects(state.service.cancel(expenseId, undefined, employee), (error) => error.statusCode === 409)
    assert.equal(state.approvals.length, 0)
  }
  const otherOwner = setup({ status: 'DRAFT', ownerId: otherManagerId })
  await assert.rejects(otherOwner.service.cancel(expenseId, undefined, employee), (error) => error.statusCode === 404)
  const managerState = setup()
  await assert.rejects(managerState.service.cancel(expenseId, undefined, manager), (error) => error.statusCode === 403)
  await assert.rejects(managerState.service.cancel(expenseId, undefined, { id: otherManagerId, role: 'FINANCE' }), (error) => error.statusCode === 403)
})

test('Finance processes approved expenses and payment reference is optional and bounded', async () => {
  const finance = { id: otherManagerId, role: 'FINANCE' }
  const state = setup({ status: 'APPROVED' })
  const processing = await state.service.processApproved(expenseId, '  PAY-100  ', finance)
  assert.equal(processing.status, 'PROCESSING')
  assert.equal(state.expense.paymentReference, 'PAY-100')
  assert.equal(state.approvals[0].actor, finance.id)
  assert.equal(state.approvals[0].previousStatus, 'APPROVED')
  assert.equal(state.audits[0].actor, finance.id)

  const noReference = setup({ status: 'APPROVED' })
  await noReference.service.processApproved(expenseId, undefined, finance)
  assert.equal(noReference.expense.paymentReference, undefined)
  await assert.rejects(state.service.processApproved(expenseId, 'x'.repeat(101), finance), (error) => error.statusCode === 400)
})

test('Finance marks processing expenses paid with server time and authenticated paidBy', async () => {
  const finance = { id: otherManagerId, role: 'FINANCE' }
  const state = setup({ status: 'PROCESSING' })
  state.expense.paymentReference = 'PAY-200'
  const result = await state.service.markPaid(expenseId, finance)
  assert.equal(result.status, 'PAID')
  assert.ok(state.expense.paidAt instanceof Date)
  assert.equal(state.expense.paidBy, finance.id)
  assert.equal(state.expense.paymentReference, 'PAY-200')
  assert.equal(state.approvals[0].actor, finance.id)
  assert.deepEqual(state.audits[0].metadata, { previousStatus: 'PROCESSING', newStatus: 'PAID' })
})

test('Finance transitions reject wrong roles and invalid or duplicate states', async () => {
  const admin = { id: otherManagerId, role: 'ADMIN' }
  const employeeState = setup({ status: 'APPROVED' })
  await assert.rejects(employeeState.service.processApproved(expenseId, undefined, admin), (error) => error.statusCode === 403)
  await assert.rejects(employeeState.service.markPaid(expenseId, admin), (error) => error.statusCode === 403)
  await assert.rejects(employeeState.service.markPaid(expenseId, { ...admin, role: 'EMPLOYEE' }), (error) => error.statusCode === 403)

  const invalid = setup({ status: 'SUBMITTED' })
  const finance = { id: otherManagerId, role: 'FINANCE' }
  await assert.rejects(invalid.service.processApproved(expenseId, undefined, finance), (error) => error.statusCode === 409)
  await assert.rejects(invalid.service.markPaid(expenseId, finance), (error) => error.statusCode === 409)
  assert.equal(invalid.approvals.length, 0)

  const duplicate = setup({ status: 'APPROVED' })
  await duplicate.service.processApproved(expenseId, undefined, finance)
  await assert.rejects(duplicate.service.processApproved(expenseId, undefined, finance), (error) => error.statusCode === 409)
  assert.equal(duplicate.approvals.length, 1)
})
