import { Link, useNavigate } from 'react-router'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { validRegistrationPassword } from '@roommate-contracts/accounts'
import { authPageHref } from './browser-session'
import './SignupView.css'

export function PasswordRecoveryView({ reset }: { reset: boolean }) {
  const navigate = useNavigate()
  const [token, setToken] = useState(() => window.location.hash.slice(1))
  const [complete, setComplete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const heading = reset ? 'Reset password' : 'Forgot password?'

  useEffect(() => { document.title = heading + ' | Roommate Finder' }, [heading])

  useEffect(() => {
    if (!reset) return
    function followResetLink() {
      if (window.location.hash === '#main-content') return
      setToken(window.location.hash.slice(1))
      setComplete(false)
      setError('')
    }
    window.addEventListener('hashchange', followResetLink)
    return () => window.removeEventListener('hashchange', followResetLink)
  }, [reset])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password') ?? '')
    if (reset && !validRegistrationPassword(password)) {
      setError('Use 15 to 128 characters for your password.')
      return
    }
    if (reset && password !== fields.get('confirm')) {
      setError('The passwords do not match. Enter your new password in both fields.')
      return
    }
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const path = reset ? 'reset-password' : 'forgot-password'
      const body = reset ? { token, password } : { email: String(fields.get('email') ?? '').trim() }
      const response = await fetch('/api/registration/' + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        signal: AbortSignal.timeout(18000), redirect: 'error',
      })
      if (!form.isConnected || (reset && window.location.hash !== '#' + token && window.location.hash !== '#main-content')) return
      if (reset && response.status === 410) {
        setToken('')
        void navigate(window.location.pathname + window.location.search, { replace: true })
        return
      }
      if (response.status !== (reset ? 200 : 202)) {
        setError(response.status === 400 && !reset ? 'Enter a valid email address.' : 'Please try again in a moment.')
        return
      }
      if (reset) {
        setToken('')
        void navigate(window.location.pathname + window.location.search, { replace: true })
      }
      setComplete(true)
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return <main id="main-content" tabIndex={-1} className="container signup-page">
    <section className="signup-card" aria-labelledby="recovery-title">
      <h1 id="recovery-title">{complete ? (reset ? 'Password updated' : 'Check your email') : heading}</h1>
      {complete ? <div className="signup-complete">
        <p role="status">{reset ? 'You can now sign in with your new password.' :
          'If this email belongs to an account with a password, you’ll receive a reset link. The link expires in 30 minutes.'}</p>
        <Link className="button" to={authPageHref('/login')}>Back to sign in</Link>
      </div> : reset && !token ? <div className="signup-complete">
        <p role="alert">This password reset link is invalid or expired.</p>
        <Link to={authPageHref('/forgot-password')}>Request a new link</Link>
      </div> : <form key={token} method="post" onSubmit={submit} onChange={() => setError('')}>
        <fieldset className="signup-fields" disabled={busy} aria-labelledby="recovery-title">
          {reset ? <>
            <label htmlFor="new-password">New password</label>
            <input id="new-password" name="password" type="password" autoComplete="new-password" aria-describedby="password-help" required />
            <p id="password-help" className="small muted">Use 15 to 128 characters.</p>
            <label htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" name="confirm" type="password" autoComplete="new-password" required />
          </> : <>
            <p>Enter the email you use to sign in.</p>
            <label htmlFor="recovery-email">Email</label>
            <input id="recovery-email" name="email" type="email" autoComplete="email" maxLength={254} required />
          </>}
          {error && <p className="signup-error" role="alert">{error}</p>}
          <button className="button button-primary" type="submit" aria-busy={busy}>
            {reset ? (busy ? 'Saving…' : 'Reset password') : (busy ? 'Sending…' : 'Send reset link')}
          </button>
          <Link className="small signup-method-link" to={authPageHref('/login')}>Back to sign in</Link>
        </fieldset>
      </form>}
    </section>
  </main>
}
