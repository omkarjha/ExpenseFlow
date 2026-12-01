import mongoose from 'mongoose'
import { EXPENSE_STATUSES } from './constants.js'

const approvalSchema = new mongoose.Schema({
  expense: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Expense',
    required: true,
  },
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  action: {
    type: String,
    required: true,
    trim: true,
  },
  previousStatus: {
    type: String,
    enum: EXPENSE_STATUSES,
    default: undefined,
  },
  newStatus: {
    type: String,
    enum: EXPENSE_STATUSES,
    required: true,
  },
  comments: {
    type: String,
    trim: true,
    maxlength: 1000,
  },
}, { timestamps: true })

const immutableOperations = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'replaceOne',
  'findOneAndReplace',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
  'bulkWrite',
]

for (const operation of immutableOperations) {
  approvalSchema.pre(operation, function rejectApprovalMutation() {
    throw new Error('Approval records are append-only.')
  })
}

approvalSchema.pre('save', function rejectApprovalResave() {
  if (!this.isNew) throw new Error('Approval records are append-only.')
})

approvalSchema.pre('deleteOne', { document: true, query: false }, function rejectApprovalDocumentDelete() {
  throw new Error('Approval records are append-only.')
})

approvalSchema.index({ expense: 1, createdAt: 1 }, { name: 'approval_expense_history' })
approvalSchema.index({ actor: 1, createdAt: -1 }, { name: 'approval_actor_history' })

const Approval = mongoose.models.Approval || mongoose.model('Approval', approvalSchema)

export default Approval
