import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import authApi from '@/lib/api/authApi'
import { ForgotPasswordPage, ResetPasswordPage } from './PasswordRecoveryPages'

vi.mock('@/lib/api/authApi', () => ({
  default: {
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
  },
}))

function renderRecovery(path) {
  return render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/login" element={<main>Sign in page</main>} />
    </Routes>
  </MemoryRouter>)
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('password recovery pages', () => {
  it('validates email and shows an account-neutral confirmation', async () => {
    const user = userEvent.setup()
    authApi.requestPasswordReset.mockResolvedValue({ message: 'ok' })
    renderRecovery('/forgot-password')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByText('Enter your work email address.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Work email'), 'person@example.test')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('This page does not confirm whether an account exists.')
  })

  it('shows a safe service error and prevents duplicate requests', async () => {
    const user = userEvent.setup()
    let resolve
    authApi.requestPasswordReset.mockReturnValue(new Promise((done) => { resolve = done }))
    renderRecovery('/forgot-password')
    await user.type(screen.getByLabelText('Work email'), 'person@example.test')
    const form = screen.getByRole('button', { name: 'Send reset link' }).closest('form')
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(authApi.requestPasswordReset).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled())
    resolve({})
  })

  it('explains when SMTP reset delivery is not configured', async () => {
    const user = userEvent.setup()
    authApi.requestPasswordReset.mockRejectedValue({ code: 'PASSWORD_RESET_UNAVAILABLE' })
    renderRecovery('/forgot-password')
    await user.type(screen.getByLabelText('Work email'), 'person@example.test')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Password reset email is not configured on the server.')
    await user.clear(screen.getByLabelText('Work email'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('validates new password confirmation and submits the one-time token', async () => {
    const user = userEvent.setup()
    authApi.resetPassword.mockResolvedValue({ message: 'ok' })
    renderRecovery('/reset-password#token=abc123')
    await user.type(screen.getByLabelText('New password'), 'new-password')
    await user.type(screen.getByLabelText('Confirm new password'), 'different-password')
    await user.click(screen.getByRole('button', { name: 'Update password' }))
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Confirm new password'))
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password')
    await user.click(screen.getByRole('button', { name: 'Update password' }))
    expect(await screen.findByRole('heading', { name: 'Password updated' })).toBeInTheDocument()
    expect(authApi.resetPassword).toHaveBeenCalledWith({ token: 'abc123', newPassword: 'new-password' })
  })

  it('does not submit without the reset token and reports an expired link safely', async () => {
    const user = userEvent.setup()
    renderRecovery('/reset-password')
    await user.type(screen.getByLabelText('New password'), 'new-password')
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password')
    await user.click(screen.getByRole('button', { name: 'Update password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This password reset link is invalid or expired.')
    expect(authApi.resetPassword).not.toHaveBeenCalled()
  })
})
