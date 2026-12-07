import { useCallback, useEffect, useSyncExternalStore, useState, type FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { useSession } from './browser-session'
import type { AccountEmails as EmailCollection } from './Account'

export function AccountEmails({ collection }: { collection: EmailCollection }) {
  const { refresh: refreshSession } = useSession()
  const snapshot = useSyncExternalStore(collection.subscribe, collection.getSnapshot)
  const emails = snapshot.items
  const [form, setForm] = useState<{ currentEmail: string } | null>(null)
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const load = useCallback(() => collection.load().then(
    () => setLoadError(false),
    (error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setLoadError(true)
    },
  ), [collection])

  useEffect(() => {
    if (!snapshot.items && !snapshot.refreshFailed) void load()
  }, [snapshot, load])

  async function change(operation: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await operation()
      setMessage(success)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the email change. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function openForm(currentEmail = '') {
    setAddress(currentEmail)
    setForm({ currentEmail })
    setError('')
    setMessage('')
  }

  function closeForm() {
    setForm(null)
    setAddress('')
    setError('')
  }

  const unchanged = !!form?.currentEmail && address.trim().toLowerCase() === form.currentEmail.toLowerCase()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (unchanged) return
    const email = address.trim()
    void change(async () => {
      await collection.add(email)
      closeForm()
    }, `Verification link sent to ${email}.`)
  }

  return <section className="account-panel" aria-labelledby="account-emails-heading">
    <div className="account-email-heading">
      <div>
        <h2 id="account-emails-heading">Email addresses</h2>
        <p>Your primary email is your sign-in address.</p>
      </div>
      {!form && <button type="button" className="account-text-button" disabled={busy || !emails}
        onClick={() => openForm()}>Add email</button>}
    </div>
    {form && <form className="account-detail-row account-add-email" onSubmit={submit}>
      <label htmlFor="account-add-email">New email address</label>
      <div>
        <input type="email" className="account-input" id="account-add-email" autoComplete="email" autoFocus
          aria-describedby={form.currentEmail ? 'account-edit-email-hint' : undefined}
          maxLength={254} required disabled={busy} value={address} onChange={(event) => setAddress(event.target.value)} />
        {form.currentEmail && <p className="account-email-hint" id="account-edit-email-hint">Verify the new address before you make it primary.</p>}
        <div className="account-inline-actions">
          <button type="button" className="account-text-button" disabled={busy} onClick={closeForm}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={busy || unchanged}>{busy ? 'Sending…' : 'Send verification link'}</button>
        </div>
      </div>
    </form>}
    {emails && <ul className="account-email-list">
      {emails.map((entry) => <li key={entry.uuid} className="account-email-entry">
        <div>
          <div>{entry.email}</div>
          <div className="account-email-badges">
            {entry.primary && <span className="account-email-status is-primary">Primary</span>}
            {entry.verified
              ? <span className="account-email-status is-verified"><Icon name="check" />Verified</span>
              : <span className="account-email-status">Not verified</span>}
          </div>
          {!entry.verified && <p className="account-email-hint">
            {entry.canResend ? 'The verification link expired.' : 'Open the verification link in your inbox.'}
          </p>}
        </div>
        {entry.primary && <button type="button" className="account-text-button" disabled={busy || !!form}
          onClick={() => openForm(entry.email)}>Edit email</button>}
        {!entry.primary && entry.verified && <button type="button" className="account-text-button" disabled={busy}
          aria-label={`Make ${entry.email} primary`}
          onClick={() => void change(async () => {
            await collection.makePrimary(entry.uuid)
            await refreshSession()
          }, `${entry.email} is now your primary email.`)}>Make primary</button>}
        {entry.canResend && <button type="button" className="account-text-button" disabled={busy}
          onClick={() => void change(() => collection.add(entry.email), `Verification link sent to ${entry.email}.`)}>Send new link</button>}
      </li>)}
    </ul>}
    {(snapshot.refreshFailed || (loadError && !emails))
      ? <div className="account-panel-message"><p role="alert">Could not load your email addresses.</p>
        <button type="button" className="account-text-button" onClick={() => void load()}>Try again</button></div>
      : !emails && <p className="account-panel-message" role="status">Loading email addresses…</p>}
    {error && <p className="account-panel-message account-form-error" role="alert">{error}</p>}
    {message && <p className="account-panel-message" role="status">{message}</p>}
  </section>
}
