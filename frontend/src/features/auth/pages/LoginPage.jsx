import { useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { isWorkspacePathForRole, workspacePath } from '@/app/navigation'
import BrandLogo from '@/components/brand/BrandLogo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import RoleUnavailablePage from '@/features/auth/pages/RoleUnavailablePage'
import './login.css'

function getLoginErrorMessage(error) {
  if (error?.code === 'INVALID_CREDENTIALS' || error?.status === 401) {
    return 'The email or password is incorrect. Please try again.'
  }
  if (error?.code === 'NETWORK_ERROR') {
    return 'ExpenseFlow could not be reached. Check your connection and try again.'
  }
  return 'Sign-in is temporarily unavailable. Please try again.'
}

function validateCredentials(email, password) {
  const errors = {}
  if (!email.trim()) errors.email = 'Enter your work email address.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter a valid email address.'
  if (!password) errors.password = 'Enter your password.'
  return errors
}

export default function LoginPage() {
  const navigate = useNavigate()
  const { login, error, isLoading, status, user } = useAuth()
  const location = useLocation()
  const submitLock = useRef(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [hasSubmitted, setHasSubmitted] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitLock.current || isLoading) return

    const errors = validateCredentials(email, password)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    submitLock.current = true
    setHasSubmitted(true)
    try {
      const session = await login({ email: email.trim().toLowerCase(), password })
      if (session) {
        const destination = location.state?.from
        if (destination && typeof destination.pathname === 'string'
          && !destination.pathname.startsWith('//')
          && isWorkspacePathForRole(destination.pathname, session.user.role)) {
          navigate({
            pathname: destination.pathname,
            search: typeof destination.search === 'string' ? destination.search : '',
            hash: typeof destination.hash === 'string' ? destination.hash : '',
          }, { replace: true })
        } else {
          navigate(workspacePath(session.user.role), { replace: true })
        }
      }
    } finally {
      submitLock.current = false
    }
  }

  if (status === 'authenticated') {
    const ownWorkspace = workspacePath(user?.role)
    return ownWorkspace === '/login'
      ? <RoleUnavailablePage />
      : <Navigate to={ownWorkspace} replace />
  }

  return (
    <main className="login-page">
      <div className="login-layout">
        <section className="login-intro" aria-labelledby="login-intro-title">
          <BrandLogo className="brand-logo-link--login" to="/login" />
          <div className="login-intro__message">
            <p className="login-eyebrow"><span aria-hidden="true" /> ExpenseFlow workspace</p>
            <h1 id="login-intro-title">Expense management, with clarity.</h1>
            <p className="login-intro__description">
              A clear place to manage company expenses and reimbursement activity.
            </p>
          </div>
          <p className="login-intro__footer">A considered approach to everyday financial operations.</p>
        </section>

        <section className="login-panel" aria-labelledby="login-title">
          <header className="login-panel__heading">
            <p className="login-eyebrow">Welcome back</p>
            <h2 id="login-title">Sign in to ExpenseFlow</h2>
            <p>Use your work account to continue.</p>
          </header>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {hasSubmitted && error && !isLoading && (
              <p className="login-form__error" role="alert" aria-live="assertive">
                {getLoginErrorMessage(error)}
              </p>
            )}

            <div className="login-field">
              <label htmlFor="login-email">Work email</label>
              <input
                autoComplete="username"
                autoCapitalize="none"
                id="login-email"
                name="email"
                type="email"
                inputMode="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setFieldErrors((current) => ({ ...current, email: undefined }))
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                required
              />
              {fieldErrors.email && <p className="login-field__error" id="login-email-error">{fieldErrors.email}</p>}
            </div>

            <div className="login-field">
              <div className="login-field__label-row">
                <label htmlFor="login-password">Password</label>
                <Link className="login-forgot-link" to="/forgot-password">Forgot password?</Link>
              </div>
              <div className="login-password-control">
                <input
                  autoComplete="current-password"
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setFieldErrors((current) => ({ ...current, password: undefined }))
                  }}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                  required
                />
                <button
                  className="login-password-toggle"
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
              {fieldErrors.password && <p className="login-field__error" id="login-password-error">{fieldErrors.password}</p>}
            </div>

            <Button className="login-submit" type="submit" disabled={isLoading}>
              {isLoading ? (
                <><span className="login-submit__indicator" aria-hidden="true" /> Signing in…</>
              ) : 'Sign in'}
            </Button>
          </form>

          <p className="login-panel__support">Need access? Contact your ExpenseFlow administrator.</p>
        </section>
      </div>
    </main>
  )
}
