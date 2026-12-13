import { Link } from 'react-router'
import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { AccountProfile } from './AccountProfile'
import { AccountHousing, AccountNotificationSettings } from './AccountPreferences'
import { AccountSecurity } from './AccountSecurity'
import { AccountModeration } from './AccountModeration'
import { AccountProfileDialog } from './AccountProfileDialog'
import { StudentVerificationDialog } from './StudentVerificationDialog'
import type { StudentVerification } from './studentVerification.mock'
import { useAccountRoute } from './useAccountRoute'
import { accountSections, initialAccount } from './accounts.mock'
import type { AccountSection, AccountSettings } from './accounts.mock'
import type { Account } from './Account'
import './AccountsView.css'

type EditableSection = Exclude<AccountSection, 'profile' | 'moderation'>

const sectionIcons = { profile: 'person', housing: 'home', notifications: 'inbox', privacy: 'lock', moderation: 'verified' } as const
const moreLinks = [
  { label: 'My applications', path: '/applications', icon: 'edit' },
  { label: 'Household planning', path: '/household', icon: 'home' },
  { label: 'Manager workspace', path: '/managers', icon: 'list' },
  { label: 'Admin tools', path: '/admin/reports', icon: 'lock' },
] as const

function isEditable(section: AccountSection | undefined): section is EditableSection {
  return !!section && section !== 'profile' && section !== 'moderation'
}

export function AccountsView({ identity }: { identity: Account }) {
  const [account, setAccount] = useState(() => structuredClone(initialAccount))
  const [draft, setDraft] = useState(() => structuredClone(initialAccount))
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<'profile' | 'student' | null>(null)
  const [student, setStudent] = useState<StudentVerification | null>(null)
  const [appealed, setAppealed] = useState(false)
  const onNavigate = useCallback(() => { setDialog(null); setNotice('') }, [])
  const section = useAccountRoute(onNavigate)
  const currentSection = accountSections.find((item) => item.id === section)
  const heading = currentSection?.label ?? 'Account page not found'

  useEffect(() => {
    const title = document.title
    document.title = `${heading} | Roommate Finder`
    return () => { document.title = title }
  }, [heading])

  function update<K extends EditableSection>(key: K, value: AccountSettings[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setNotice('')
  }

  function save() {
    if (!isEditable(section)) return
    const value = draft[section]
    setAccount((current) => ({ ...current, [section]: value }))
    setDraft((current) => ({ ...current, [section]: value }))
    setNotice(`${heading} saved.`)
  }

  function discard() {
    if (!isEditable(section)) return
    setDraft((current) => ({ ...current, [section]: structuredClone(account[section]) }))
    setNotice('Unsaved changes discarded for this section.')
  }

  const dirty = isEditable(section) && JSON.stringify(draft[section]) !== JSON.stringify(account[section])
  const actions = { dirty, onSave: save, onDiscard: discard }
  return <>
    <main id="main-content" className="container account-main" tabIndex={-1}>
      <nav className="account-nav" aria-labelledby="account-nav-label">
        <p id="account-nav-label">Account settings</p>
        <ul>
          {accountSections.map((item) => <li key={item.id}>
            <Link to={item.path} aria-current={section === item.id ? 'page' : undefined}>
              <Icon name={sectionIcons[item.id]} />{item.label}
            </Link>
          </li>)}
        </ul>
        <p id="account-more-label">More</p>
        <ul aria-labelledby="account-more-label">
          {moreLinks.map((item) => <li key={item.path}><Link to={item.path}><Icon name={item.icon} />{item.label}</Link></li>)}
        </ul>
      </nav>
      <section className="account-content" aria-labelledby="account-section-heading">
        <header className="account-heading">
          <h1 id="account-section-heading">{heading}</h1>
          {currentSection?.description && <p>{currentSection.description}</p>}
        </header>
        {section === 'profile' && <>
          <AccountProfile account={identity} />
          <div className="account-panel"><div className="account-form-content">
            <div className="account-private-details"><h3>Member profile</h3><p className="small muted">See what other members see, and ask for references.</p></div>
            <button type="button" className="account-text-button" onClick={() => setDialog('profile')}>View profile<Icon name="arrow" /></button>
          </div></div>
        </>}
        {section === 'housing' && <AccountHousing {...actions} value={draft.housing} onChange={(value) => update('housing', value)} />}
        {section === 'notifications' && <AccountNotificationSettings {...actions} value={draft.notifications} onChange={(value) => update('notifications', value)} />}
        {section === 'privacy' && <AccountSecurity {...actions} email={identity.email} visible={draft.privacy.profileVisible} onChange={(profileVisible) => update('privacy', { profileVisible })}
          student={student} onVerifyStudent={() => setDialog('student')} />}
        {section === 'moderation' && <AccountModeration appealed={appealed} onAppeal={() => { setAppealed(true); setNotice('Appeal submitted. An admin will review the decision again.') }} />}
        {!section && <Link className="account-text-button" to="/account/personal">Go to personal details<Icon name="arrow" /></Link>}
      </section>
      <div role="status" className={`account-notice ${notice ? 'has-notice' : ''}`}>{notice}{notice && <button aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="close" /></button>}</div>
    </main>
    {dialog === 'profile' && <AccountProfileDialog name={identity.profile.fullName ?? ''} visible={account.privacy.profileVisible} student={student} onClose={() => setDialog(null)} />}
    {dialog === 'student' && <StudentVerificationDialog onClose={() => setDialog(null)} onVerified={(verification) => { setStudent(verification); setDialog(null); setNotice('Student status verified.') }} />}
  </>
}
