import { Link } from 'react-router'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { publicRegistrationRoles, validRegistrationPassword } from '@roommate-contracts/accounts'
import type { PublicRegistrationRole } from '@roommate-contracts/accounts'
import { Icon } from '../../components/Icon'
import { googleSignupEnabled, register, startGoogleSignup } from './registration'
import { authPageHref } from './browser-session'
import './SignupView.css'

const roleLabels: Record<PublicRegistrationRole, string> = {
  renter: 'Find a place to rent',
  roommate_seeker: 'Find a roommate',
  landlord: 'Rent out my property',
  property_manager: 'Manage rental properties',
}

function rolesFor(form: HTMLFormElement): PublicRegistrationRole[] {
  const selectedRoles = new FormData(form).getAll('roles')
  return publicRegistrationRoles.filter((role) => selectedRoles.includes(role))
}

export function SignupView() {
  const key = useRef<string | null>(null)
  const inFlight = useRef(false)
  const passwordInput = useRef<HTMLInputElement>(null)
  const [submitting, setSubmitting] = useState(false)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const passwordToggleLabel = passwordVisible ? 'Hide password' : 'Show password'
  const [googleEnabled, setGoogleEnabled] = useState(false)
  const [googleResult] = useState(() => new URLSearchParams(window.location.search).get('google'))
  const [complete, setComplete] = useState(googleResult === 'check-email')
  const [error, setError] = useState<ReactNode>(googleResult === 'conflict'
    ? 'Google sign-up conflicts with an existing registration. If you have a verification email, use that link.'
    : googleResult === 'failed' ? 'Google sign-up did not finish. Try again.' : '')

  useEffect(() => {
    const previous = document.title
    document.title = 'Sign up | Roommate Finder'
    return () => { document.title = previous }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void googleSignupEnabled(controller.signal).then(setGoogleEnabled).catch(() => {})
    return () => controller.abort()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return

    const data = new FormData(event.currentTarget)
    const fullName = String(data.get('fullName') ?? '').trim()
    const email = String(data.get('email') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const roles = rolesFor(event.currentTarget)

    if (!fullName) { setError('Enter your full name.'); return }
    if (!validRegistrationPassword(password)) { setError('Use 15 to 128 characters for your password.'); return }

    inFlight.current = true
    setSubmitting(true)
    setError('')
    try {
      key.current ??= crypto.randomUUID()
      await register({ fullName, email, password, roles }, key.current)
      key.current = null
      setComplete(true)
    } catch (failure) {
      if (failure instanceof Error && failure.cause === 410) key.current = null
      if (failure instanceof Error && failure.cause === 409) {
        setError(<>Already have an account? <Link to={authPageHref('/login')}>Sign in</Link> with your password. {failure.message}</>)
      } else {
        setError(failure instanceof Error ? failure.message : 'Registration could not be completed. Try again.')
      }
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  async function continueWithGoogle(form: HTMLFormElement | null) {
    if (!form || inFlight.current) return
    const roles = rolesFor(form)

    inFlight.current = true
    setSubmitting(true)
    setError('')
    try {
      const authorizationUrl = await startGoogleSignup(roles)
      if (form.isConnected) window.location.assign(authorizationUrl)
    } catch {
      inFlight.current = false
      setSubmitting(false)
      setError('Could not start Google sign-up. Please try again.')
    }
  }

  return <main className="signup-page container" id="main-content" tabIndex={-1}>
    <section className="signup-card" aria-labelledby="signup-title">
      {complete ? <div role="status" className="signup-complete">
        <h1 id="signup-title">Check your email</h1>
        <p>Open the verification link we sent to activate your account.</p>
        <Link className="button" to={authPageHref('/login')}>Sign in</Link>
      </div> : <>
        <h1 id="signup-title">Create your account</h1>
        <form method="post" onSubmit={submit} onChange={() => { key.current = null; setError('') }}>
          <fieldset className="signup-fields" disabled={submitting} aria-labelledby="signup-title">
            <label htmlFor="signup-name">Full name</label>
            <input id="signup-name" name="fullName" autoComplete="name" required maxLength={200} />

            <label htmlFor="signup-email">Email</label>
            <input id="signup-email" name="email" type="email" autoComplete="email" required maxLength={254} />

            <label htmlFor="signup-password">Password</label>
            <div className="signup-password-field">
              <input ref={passwordInput} id="signup-password" name="password" type={passwordVisible ? 'text' : 'password'}
                autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                aria-describedby="signup-password-help" onBlur={() => setPasswordVisible(false)} required />
              <button type="button" className="signup-password-toggle" aria-controls="signup-password"
                aria-label={passwordToggleLabel} title={passwordToggleLabel}
                onPointerDown={event => event.preventDefault()}
                onClick={() => {
                  passwordInput.current?.focus()
                  setPasswordVisible(visible => !visible)
                }}>
                <Icon name={passwordVisible ? 'eye-closed' : 'eye'} />
              </button>
            </div>
            <p id="signup-password-help" className="small muted">Use 15 to 128 characters.</p>

            <fieldset className="signup-roles">
              <legend>What would you like to do?</legend>
              {publicRegistrationRoles.map((role) => <label key={role}>
                <input type="checkbox" name="roles" value={role} />
                {roleLabels[role]}
              </label>)}
            </fieldset>

            {error && <p className="signup-error" role="alert">{error}</p>}
            <button type="submit" className="button button-primary">
              {submitting ? 'Submitting…' : 'Create account'}
            </button>
            {googleEnabled && <button type="button" className="button" onClick={(event) => void continueWithGoogle(event.currentTarget.form)}>
              Continue with Google
            </button>}
          </fieldset>
        </form>
      </>}
    </section>
  </main>
}
