import { Link } from 'react-router'
import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { AccountProfile } from './AccountProfile'
import { AccountHousing, AccountNotificationSettings } from './AccountPreferences'
import { AccountSecurity } from './AccountSecurity'
import { useAccountRoute } from './useAccountRoute'
import { accountSections, initialAccount } from './accounts.mock'
import type { AccountSection, AccountSettings } from './accounts.mock'
import type { Account } from './Account'
import './AccountsView.css'

type EditableSection = Exclude<AccountSection, 'profile'>

const sectionIcons = { profile: 'person', housing: 'home', notifications: 'inbox', privacy: 'lock' } as const

export function AccountsView({ identity }: { identity: Account }) {
  const [account, setAccount] = useState(() => structuredClone(initialAccount))
  const [draft, setDraft] = useState(() => structuredClone(initialAccount))
  const [notice, setNotice] = useState('')
  const onNavigate = useCallback(() => setNotice(''), [])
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
    if (!section || section === 'profile') return
    const value = draft[section]
    setAccount((current) => ({ ...current, [section]: value }))
    setDraft((current) => ({ ...current, [section]: value }))
    setNotice(`${heading} saved.`)
  }

  function discard() {
    if (!section || section === 'profile') return
    setDraft((current) => ({ ...current, [section]: structuredClone(account[section]) }))
    setNotice('Unsaved changes discarded for this section.')
  }

  const dirty = !!section && section !== 'profile' && JSON.stringify(draft[section]) !== JSON.stringify(account[section])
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
      </nav>
      <section className="account-content" aria-labelledby="account-section-heading">
        <header className="account-heading">
          <h1 id="account-section-heading">{heading}</h1>
          {currentSection?.description && <p>{currentSection.description}</p>}
        </header>
        {section === 'profile' && <AccountProfile account={identity} />}
        {section === 'housing' && <AccountHousing {...actions} value={draft.housing} onChange={(value) => update('housing', value)} />}
        {section === 'notifications' && <AccountNotificationSettings {...actions} value={draft.notifications} onChange={(value) => update('notifications', value)} />}
        {section === 'privacy' && <AccountSecurity {...actions} email={identity.email} visible={draft.privacy.profileVisible} onChange={(profileVisible) => update('privacy', { profileVisible })} />}
        {!section && <Link className="account-text-button" to="/account/personal">Go to personal details<Icon name="arrow" /></Link>}
      </section>
      <div role="status" className={`account-notice ${notice ? 'has-notice' : ''}`}>{notice}{notice && <button aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="close" /></button>}</div>
    </main>
  </>
}
