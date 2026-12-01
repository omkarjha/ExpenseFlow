import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import BrandLogo from '@/components/brand/BrandLogo'
import { Button } from '@/components/ui/button'
import authApi from '@/lib/api/authApi'
import './password-recovery.css'

function RecoveryLayout({ title, description, children }) {
  return (
    <main className="login-page password-recovery-page">
      <section className="password-recovery-panel" aria-labelledby="recovery-title">
        <BrandLogo className="brand-logo-link--recovery" to="/login" />
        <p className="login-eyebrow">ExpenseFlow account</p>
        <h1 id="recovery-title">{title}</h1>
        <p className="password-recovery-description">{description}</p>
        {children}
      </section>
    </main>
  )
}

function recoveryError(error) {
  if (error?.code === 'PASSWORD_RESET_UNAVAILABLE') return 'Password reset email is not configured on the server. Contact your ExpenseFlow administrator.'
  if (error?.code === 'NETWORK_ERROR') return 'ExpenseFlow could not be reached. Check your connection and try again.'
  return 'Password recovery is temporarily unavailable. Please try again later.'
}

export function ForgotPasswordPage() {
  const lock = useRef(false)
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (lock.current || loading) return
    const normalizedEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFieldError(email.trim() ? 'Enter a valid work email address.' : 'Enter your work email address.')
      return
    }
    lock.current = true
    setLoading(true)
    setError('')
    try {
      await authApi.requestPasswordReset(normalizedEmail)
      setSubmitted(true)
    } catch (requestError) {
      setError(recoveryError(requestError))
    } finally {
      lock.current = false
      setLoading(false)
    }
  }

  return (
    <RecoveryLayout title={submitted ? 'Check your email' : 'Reset your password'} description={submitted
      ? 'If an active account matches that address, password reset instructions will be sent shortly.'
      : 'Enter your work email and we’ll send a one-time reset link if an active account matches.'}>
      {!submitted ? (
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          {error && <p className="login-form__error" role="alert">{error}</p>}
          <div className="login-field">
            <label htmlFor="recovery-email">Work email</label>
            <input id="recovery-email" type="email" inputMode="email" autoComplete="email" value={email}
            onChange={(event) => { setEmail(event.target.value); setFieldError(''); setError('') }} aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? 'recovery-email-error' : undefined} required />
            {fieldError && <p className="login-field__error" id="recovery-email-error">{fieldError}</p>}
          </div>
          <Button className="login-submit" type="submit" disabled={loading}>
            {loading ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      ) : (
        <p className="password-recovery-confirmation" role="status">Check your inbox and spam folder. This page does not confirm whether an account exists.</p>
      )}
      <Link className="password-recovery-back" to="/login">Back to sign in</Link>
    </RecoveryLayout>
  )
}

export function ResetPasswordPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') ?? '')
  const lock = useRef(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [complete, setComplete] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')

  useEffect(() => {
    if (location.hash) window.history.replaceState(null, '', location.pathname + location.search)
  }, [location.hash, location.pathname, location.search])

  async function handleSubmit(event) {
    event.preventDefault()
    if (lock.current || loading) return
    if (!newPassword) return setFieldError('Enter a new password.')
    if (new TextEncoder().encode(newPassword).length > 72) return setFieldError('Password must be no more than 72 UTF-8 bytes.')
    if (newPassword !== confirmPassword) return setFieldError('Passwords do not match.')
    if (!token) return setError('This password reset link is invalid or expired. Request a new link to continue.')
    lock.current = true
    setLoading(true)
    setError('')
    try {
      await authApi.resetPassword({ token, newPassword })
      setComplete(true)
    } catch (requestError) {
      setError(requestError?.code === 'INVALID_OR_EXPIRED_RESET_TOKEN'
        ? 'This password reset link is invalid or expired. Request a new link to continue.'
        : recoveryError(requestError))
    } finally {
      lock.current = false
      setLoading(false)
    }
  }

  return (
    <RecoveryLayout title={complete ? 'Password updated' : 'Choose a new password'} description={complete
      ? 'Your password was changed. Sign in with your new password.'
      : 'Set a new password for your ExpenseFlow account.'}>
      {!complete && (
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          {error && <p className="login-form__error" role="alert">{error}</p>}
          <div className="login-field">
            <label htmlFor="new-password">New password</label>
            <input id="new-password" type="password" autoComplete="new-password" value={newPassword}
              onChange={(event) => { setNewPassword(event.target.value); setFieldError('') }} aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? 'new-password-error' : undefined} required />
          </div>
          <div className="login-field">
            <label htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword}
              onChange={(event) => { setConfirmPassword(event.target.value); setFieldError('') }}
              aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? 'new-password-error' : undefined} required />
            {fieldError && <p className="login-field__error" id="new-password-error">{fieldError}</p>}
          </div>
          <Button className="login-submit" type="submit" disabled={loading}>{loading ? 'Updating…' : 'Update password'}</Button>
        </form>
      )}
      <Link className="password-recovery-back" to="/login">{complete ? 'Sign in' : 'Back to sign in'}</Link>
    </RecoveryLayout>
  )
}
