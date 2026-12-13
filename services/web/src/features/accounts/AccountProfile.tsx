import { useState, type FormEvent } from 'react'
import { AccountEmails } from './AccountEmails'
import type { Account } from './Account'
import { useSession } from './browser-session'

export function AccountProfile({ account }: { account: Account }) {
  const fullName = account.profile.fullName
  const { refresh } = useSession()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function edit() {
    setName(fullName ?? '')
    setMessage('')
    setError('')
    setEditing(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await account.profile.setFullName(name)
      await refresh()
      setEditing(false)
      setMessage('Name saved.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save your name. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="account-personal">
    <div className="account-panel">
      {editing ? <form className="account-name-form" onSubmit={save}>
        <label className="sr-only" htmlFor="account-full-name">Full name</label>
        <input className="account-input" id="account-full-name" autoComplete="name" autoFocus
          maxLength={200} required value={name} onChange={(event) => setName(event.target.value)} disabled={saving} />
        {error && <p className="account-form-error" role="alert">{error}</p>}
        <div className="account-inline-actions">
          <button type="button" className="account-text-button" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={saving || !name.trim()}>{saving ? 'Saving…' : 'Save name'}</button>
        </div>
      </form> : <div className="account-name-row">
        <span>{fullName ?? 'Unavailable'}</span>
        <button type="button" className="account-text-button" onClick={edit}>Edit name</button>
      </div>}
      {message && <p className="account-panel-message" role="status">{message}</p>}
    </div>
    <AccountEmails collection={account.emails} />
  </div>
}
