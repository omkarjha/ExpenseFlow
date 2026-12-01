import mongoose from 'mongoose'
import { EXPENSE_STATUSES } from './constants.js'
import { isSupportedCurrency } from '../utils/currency.js'

const EXPENSE_TEXT_LIMITS = Object.freeze({
  title: 120,
  description: 2000,
  merchant: 120,
  paymentReference: 100,
})

const receiptMetadataSchema = new mongoose.Schema({
  originalName: {
    type: String,
    required: true,
    trim: true,
  },
  mimeType: {
    type: String,
    required: true,
    trim: true,
  },
  sizeBytes: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isSafeInteger,
      message: 'Receipt size must be a positive integer.',
    },
  },
  storageKey: {
    type: String,
    required: true,
    trim: true,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
}, { _id: false })

const expenseSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  assignedManager: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: EXPENSE_TEXT_LIMITS.title,
  },
  description: {
    type: String,
    trim: true,
    maxlength: EXPENSE_TEXT_LIMITS.description,
  },
  amountMinor: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isSafeInteger,
      message: 'Expense amount must be a positive integer in minor currency units.',
    },
  },
  currency: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    validate: {
      validator: isSupportedCurrency,
      message: 'Currency must be a supported ISO 4217 currency code.',
    },
  },
  expenseDate: {
    type: Date,
    required: true,
    validate: {
      validator(value) {
        return value <= new Date()
      },
      message: 'Expense date cannot be in the future.',
    },
  },
  merchant: {
    type: String,
    trim: true,
    maxlength: EXPENSE_TEXT_LIMITS.merchant,
  },
  receipts: {
    type: [receiptMetadataSchema],
    default: [],
  },
  status: {
    type: String,
    enum: EXPENSE_STATUSES,
    required: true,
    default: 'DRAFT',
  },
  submittedAt: {
    type: Date,
  },
  paidAt: {
    type: Date,
  },
  paidBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  paymentReference: {
    type: String,
    trim: true,
    maxlength: EXPENSE_TEXT_LIMITS.paymentReference,
  },
}, { timestamps: true })

expenseSchema.index(
  { employee: 1, status: 1, createdAt: -1 },
  { name: 'expense_employee_status_created' },
)
expenseSchema.index(
  { assignedManager: 1, status: 1, createdAt: -1 },
  { name: 'expense_manager_status_created' },
)

const Expense = mongoose.models.Expense || mongoose.model('Expense', expenseSchema)

export default Expense

export { EXPENSE_TEXT_LIMITS }
