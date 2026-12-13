import { Link, useLocation, useNavigate } from 'react-router'
import { useRef, useState } from 'react'
import { Icon } from '../Icon'
import { authPageHref, isPrivatePath, useSession } from '../../features/accounts/browser-session'
import { isCreateListingPath } from '../../features/listing-create/route'
import './SiteHeader.css'

const navigation = [
  ['Homes', '/listings'], ['Roommates', '/roommates'], ['Community', '/community'],
] as const

export function SiteHeader({ savedCount }: { savedCount: number }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === location.key
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState(false)
  const { account, status, logout } = useSession()
  const menuButton = useRef<HTMLButtonElement>(null)
  const pathname = location.pathname.replace(/\/+$/, '') || '/'
  const isHome = pathname.startsWith('/listings/') || isCreateListingPath(pathname)

  async function signOut() {
    setSigningOut(true)
    setLogoutError(false)
    try {
      await logout()
      setOpenAt(null)
      if (isPrivatePath(window.location.pathname)) void navigate('/listings', { replace: true })
    } catch {
      setLogoutError(true)
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <header className="site-header">
      <a className="button skip-link" href="#main-content">Skip to content</a>
      <div className="container header-inner" onKeyDown={(event) => {
        if (event.key === 'Escape') { setOpenAt(null); menuButton.current?.focus() }
      }}>
        <Link className="wordmark" to="/">roommate finder<span aria-hidden="true">.</span></Link>
        <button ref={menuButton} className="menu-button" aria-controls="site-navigation" aria-expanded={open}
          onClick={() => setOpenAt(open ? null : location.key)}>
          {open ? 'Close' : 'Menu'}<Icon name={open ? 'close' : 'menu'} />
        </button>
        <nav onClick={event => {
          if (event.target instanceof Element && event.target.closest('a')) setOpenAt(null)
        }} id="site-navigation" className={open ? 'site-navigation is-open' : 'site-navigation'} aria-label="Main">
          {navigation.map(([label, href]) => (
            <Link key={href} to={href} aria-current={pathname === href || (label === 'Homes' && isHome) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
          {account ? <>
            <Link to="/managers" aria-current={/^\/managers(\/|$)/.test(pathname) ? 'page' : undefined}>For managers</Link>
            <Link to="/saved" className="account-start" aria-current={pathname === '/saved' || pathname === '/shortlist' ? 'page' : undefined}>
              <Icon name="heart" filled={savedCount > 0} />Saved{savedCount > 0 && <span className="saved-count">{savedCount}</span>}
            </Link>
            <button type="button" className="header-signout" onClick={signOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
            {logoutError && <p className="header-signout-error small" role="alert">Could not sign out. Try again.</p>}
          </> : status !== 'loading' && <>
            <Link to={authPageHref('/login')} className="account-start" aria-current={pathname === '/login' ? 'page' : undefined}>Sign in</Link>
            <Link to={authPageHref('/signup')} aria-current={pathname === '/signup' ? 'page' : undefined}>Sign up</Link>
          </>}
        </nav>
        {account && <Link className="header-account" to="/account/personal" aria-label="Your account" aria-current={/^\/account(\/|$)/.test(pathname) ? 'page' : undefined}>
          <span className="header-avatar"><Icon name="person" /></span><span className="header-account-label">Account</span>
        </Link>}
      </div>
    </header>
  )
}
