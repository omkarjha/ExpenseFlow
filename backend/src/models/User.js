import mongoose from 'mongoose'
import { USER_ROLES } from './constants.js'

function removePasswordHash(_document, serializedUser) {
  delete serializedUser.passwordHash
  return serializedUser
}

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  passwordHash: {
    type: String,
    required: true,
    trim: true,
    select: false,
  },
  employeeId: {
    type: String,
    required: true,
    trim: true,
  },
  department: {
    type: String,
    trim: true,
  },
  designation: {
    type: String,
    trim: true,
  },
  role: {
    type: String,
    enum: USER_ROLES,
    required: true,
  },
  manager: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    validate: {
      validator(managerId) {
        return managerId == null || !this._id || String(managerId) !== String(this._id)
      },
      message: 'A user cannot be their own manager.',
    },
  },
  accountStatus: {
    type: String,
    required: true,
    trim: true,
  },
}, {
  timestamps: true,
  toJSON: { transform: removePasswordHash },
  toObject: { transform: removePasswordHash },
})

userSchema.index({ email: 1 }, { unique: true, name: 'user_email_unique' })
userSchema.index({ manager: 1 }, { name: 'user_manager_lookup' })

const User = mongoose.models.User || mongoose.model('User', userSchema)

export default User
