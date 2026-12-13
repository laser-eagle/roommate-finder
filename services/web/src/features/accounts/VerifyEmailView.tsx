import { Link, useNavigate } from 'react-router'
import { useEffect, useRef, useState } from 'react'
import { activateEmail } from './registration'
import { verifyAddedEmail } from './account-settings'
import './SignupView.css'

export function VerifyEmailView() {
  const navigate = useNavigate()
  const [token, setToken] = useState(() => window.location.hash.slice(1))
  const [additional] = useState(() => new URLSearchParams(window.location.search).get('purpose') === 'additional-email')
  const [active, setActive] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)

  useEffect(() => {
    document.title = 'Verify email | Roommate Finder'
    function followVerificationLink() {
      if (window.location.hash === '#main-content') return
      setToken(window.location.hash.slice(1))
      setActive(false)
      setError('')
    }
    window.addEventListener('hashchange', followVerificationLink)
    return () => window.removeEventListener('hashchange', followVerificationLink)
  }, [])

  async function activate(button: HTMLButtonElement) {
    if (inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    setError('')
    try {
      if (additional) {
        await verifyAddedEmail(token)
        const updates = new BroadcastChannel('account-email-changes')
        updates.postMessage('verified')
        updates.close()
      } else await activateEmail(token)
      if (!button.isConnected || (window.location.hash !== '#' + token && window.location.hash !== '#main-content')) return
      void navigate(window.location.pathname + window.location.search, { replace: true })
      setToken('')
      setActive(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not verify your email. Try again.')
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  return <main className="signup-page container" id="main-content" tabIndex={-1}>
    <section className="signup-card signup-complete" aria-labelledby="verification-title">
      <h1 id="verification-title">{active ? (additional ? 'Email verified' : 'Your account is active') : 'Verify your email'}</h1>
      {active ? <>
        <p role="status">{additional ? 'You can now make this address primary in Personal details.' : 'Your email is verified.'}</p>
        {additional
          ? <Link className="button" to="/account/personal">Go to Personal details</Link>
          : <Link className="button" to="/listings">Browse homes</Link>}
      </> : token ? <>
        <p>{additional ? 'Confirm that you can receive mail at the address you added.' : 'Confirm your email address to activate your account.'}</p>
        {error && <p className="signup-error" role="alert">{error}</p>}
        <button className="button button-primary" type="button" disabled={submitting} onClick={event => void activate(event.currentTarget)}>
          {additional ? (submitting ? 'Verifying…' : 'Verify email address') : (submitting ? 'Activating…' : 'Activate account')}
        </button>
      </> : <p>Open the verification link in your email to continue.</p>}
    </section>
  </main>
}
