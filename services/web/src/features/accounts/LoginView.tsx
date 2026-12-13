import { Link, useNavigate } from 'react-router'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authPageHref, login, useSession } from './browser-session'
import './SignupView.css'

export function LoginView({ destination }: { destination: string }) {
  const navigate = useNavigate()
  const { account, status, refresh } = useSession()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const busy = submitting || status === 'loading'

  useEffect(() => { document.title = 'Sign in | Roommate Finder' }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || busy) return
    const loginUrl = window.location.href
    const data = new FormData(event.currentTarget)
    inFlight.current = true
    setSubmitting(true)
    setError('')
    try {
      await login(String(data.get('email') ?? '').trim(), String(data.get('password') ?? ''))
      if (!await refresh()) throw new Error('Could not confirm sign-in. Please try again.')
      if (window.location.href === loginUrl) void navigate(destination, { replace: true })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not sign in. Please try again.')
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  return <main id="main-content" tabIndex={-1} className="container signup-page">
    <section className="signup-card" aria-labelledby="login-title">
      <h1 id="login-title">Sign in</h1>
      {account && !submitting ? <div className="signup-complete">
        <p>You’re signed in.</p>
        <Link className="button button-primary" to={destination}>Continue</Link>
      </div> : <form method="post" onSubmit={submit} onChange={() => setError('')}>
        <fieldset className="signup-fields" disabled={submitting} aria-labelledby="login-title">
          <label htmlFor="login-email">Email</label>
          <input id="login-email" name="email" type="email" autoComplete="username" required maxLength={254} />
          <label htmlFor="login-password">Password</label>
          <input id="login-password" name="password" type="password" autoComplete="current-password" required />
          <Link className="small login-forgot-password" to={authPageHref('/forgot-password')}>Forgot password?</Link>
          {error && <p className="signup-error" role="alert">{error}</p>}
          <button className="button button-primary" type="submit" disabled={busy} aria-busy={busy} aria-live="polite">
            {submitting ? 'Signing in…' : status === 'loading' ? 'Checking sign-in…' : 'Sign in'}
          </button>
          <p className="small signup-method-link">New to Roommate Finder? <Link to={authPageHref('/signup')}>Sign up</Link></p>
        </fieldset>
      </form>}
    </section>
  </main>
}
