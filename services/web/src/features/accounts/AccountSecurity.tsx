import { useState } from 'react'
import { useNavigate } from 'react-router'
import { PreviewDialog } from '../../components/PreviewDialog/PreviewDialog'
import { AccountSaveBar, AccountToggle } from './AccountControls'
import { useSession } from './browser-session'

export function AccountSecurity({ email, visible, dirty, onChange, onSave, onDiscard }: {
  email: string
  visible: boolean; dirty: boolean; onChange: (visible: boolean) => void
  onSave: () => void; onDiscard: () => void
}) {
  const { logout } = useSession()
  const navigate = useNavigate()
  const [signOutState, setSignOutState] = useState<'idle' | 'confirming' | 'signing-out'>('idle')
  const signingOut = signOutState === 'signing-out'
  const [error, setError] = useState('')

  async function signOutAll() {
    setSignOutState('signing-out')
    setError('')
    try {
      await logout('all-devices')
      void navigate('/listings', { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign out of all devices. Try again.')
      setSignOutState('idle')
    }
  }

  return <>
    <form className="account-panel" aria-labelledby="account-section-heading" onSubmit={(event) => { event.preventDefault(); onSave() }}>
      <div className="account-form-content">
        <div className="account-security-block"><h3>Sign-in email</h3><p className="small muted">{email}</p></div>
        <AccountToggle title="Show my profile" description="Let signed-in members view your profile." checked={visible} onChange={onChange} />
        <div className="account-private-details"><h3>Private information</h3><p className="small muted">Your full name, email address, and housing preferences are not included in your public profile.</p></div>
        <div className="account-session"><span className="account-session-icon" aria-hidden="true">↳</span><div><h3>Current session</h3><p className="small muted">This browser</p></div><span className="account-status">Active now</span></div>
        <div>
          <button type="button" className="button" aria-haspopup="dialog" onClick={() => setSignOutState('confirming')} disabled={signingOut} aria-busy={signingOut}>
            {signingOut ? 'Signing out…' : 'Sign out of all devices'}
          </button>
          {error && <p className="account-form-error" role="alert">{error}</p>}
        </div>
      </div>
      <AccountSaveBar dirty={dirty} onDiscard={onDiscard} />
    </form>
    {signOutState === 'confirming' && <PreviewDialog title="Sign out of all devices?" onClose={() => setSignOutState('idle')}>
      <div className="dialog-confirmation">
        <p>You’ll need to sign in again on this device and every other device where you’re signed in.</p>
        <div className="account-password-actions">
          <button type="button" className="button" onClick={() => setSignOutState('idle')}>Cancel</button>
          <button type="button" className="button button-primary" onClick={signOutAll}>Sign out of all devices</button>
        </div>
      </div>
    </PreviewDialog>}
  </>
}
