import { useState } from 'react'
import { Outlet, Route, Routes, useLocation, useNavigate, useOutletContext } from 'react-router'
import { SiteHeader } from './components/SiteHeader/SiteHeader'
import { AccountsView } from './features/accounts/AccountsView'
import { loginDestination, useSession } from './features/accounts/browser-session'
import { LoginView } from './features/accounts/LoginView'
import { PasswordRecoveryView } from './features/accounts/PasswordRecoveryView'
import { SignupView } from './features/accounts/SignupView'
import { VerifyEmailView } from './features/accounts/VerifyEmailView'
import { DiscoveryView } from './features/discovery/DiscoveryView'
import { useSavedHomes } from './features/discovery/useSavedHomes'
import { CreateListingPage } from './features/listing-create/CreateListingPage'
import { createListingPath, managerCreateListingPath } from './features/listing-create/route'
import { ListingDetailView } from './features/listing-detail/ListingDetailView'
import { ManagersView } from './features/managers/ManagersView'
import type { ManagedListing } from './features/managers/managers.mock'
import { useRouteFocus } from './navigation'
import { WelcomeView } from './features/auth/WelcomeView'
import { BusinessProfileView } from './features/business/BusinessProfileView'
import { ShortlistView } from './features/shortlist/ShortlistView'
import { ApplicationFormView } from './features/applications/ApplicationFormView'
import { ApplicationsView } from './features/applications/ApplicationsView'
import { HouseholdView } from './features/household/HouseholdView'
import { AdminView } from './features/admin/AdminView'

export default function App() {
  const { pathname, search } = useLocation()
  const { account } = useSession()
  const savedHomes = useSavedHomes()
  useRouteFocus()
  const detail = <ListingDetailView key={pathname + search} {...savedHomes} />
  function discover(page: 'listings' | 'roommates' | 'community' | 'saved') {
    return <DiscoveryView key={page + search} page={page} {...savedHomes} />
  }

  return <>
    <SiteHeader savedCount={savedHomes.savedIds.length} />
    <Routes>
      <Route path="/" element={<WelcomeView />} />
      <Route path="/listings" element={discover('listings')} />
      <Route path="/listings/:listingId" element={detail} />
      <Route path="/roommates" element={discover('roommates')} />
      <Route path="/community" element={discover('community')} />
      <Route path="/business/:businessId?" element={<BusinessProfileView key={pathname} />} />
      <Route path="/login" element={<LoginView destination={loginDestination()} />} />
      <Route path="/signup" element={<SignupView key={search} />} />
      <Route path="/verify-email" element={<VerifyEmailView key={search} />} />
      <Route path="/forgot-password" element={<PasswordRecoveryView key="forgot" reset={false} />} />
      <Route path="/reset-password" element={<PasswordRecoveryView key="reset" reset />} />
      <Route element={<RequireSession />}>
        <Route path="/account/*" element={account && <AccountsView key={account.accountUuid} identity={account} />} />
        <Route path="/saved" element={discover('saved')} />
        <Route path="/saved/*" element={detail} />
        <Route path="/shortlist" element={<ShortlistView />} />
        <Route path="/listings/:listingId/apply" element={<ApplicationFormView key={pathname} />} />
        <Route path="/applications" element={<ApplicationsView />} />
        <Route path="/household" element={<HouseholdView />} />
        <Route path="/admin/*" element={<AdminView />} />
        <Route element={<ListingManagement key={account?.accountUuid} />}>
          <Route path="/managers/*" element={<ManagerPage />} />
          <Route path={createListingPath} element={<CreateDraft />} />
          <Route path={managerCreateListingPath} element={<CreateDraft />} />
        </Route>
      </Route>
      <Route path="*" element={detail} />
    </Routes>
  </>
}

function RequireSession() {
  const session = useSession()
  if (session.account) return <Outlet />
  if (session.status === 'signed-out') return <LoginView destination={loginDestination()} />
  if (session.status === 'loading') return <main id="main-content" tabIndex={-1} className="container session-placeholder" aria-busy="true" aria-label="Loading page" />
  return <main id="main-content" tabIndex={-1} className="container signup-page">
    <p role="alert">Could not check sign-in.</p>
    <button type="button" className="button" onClick={session.refresh}>Try again</button>
  </main>
}

type DraftContext = { draft: ManagedListing | null; setDraft: (draft: ManagedListing) => void }

function ListingManagement() {
  const [draft, setDraft] = useState<ManagedListing | null>(null)
  return <Outlet context={{ draft, setDraft } satisfies DraftContext} />
}

function ManagerPage() {
  const { draft } = useOutletContext<DraftContext>()
  const { pathname, search } = useLocation()
  const workspace = pathname.replace(/\/+$/, '') !== '/managers' || new URLSearchParams(search).get('view') === 'workspace'
  return <ManagersView key={workspace ? 'workspace' : 'overview'} workspace={workspace} initialDraft={draft} />
}

function CreateDraft() {
  const { setDraft } = useOutletContext<DraftContext>()
  const navigate = useNavigate()
  return <CreateListingPage onSave={draft => {
    setDraft(draft)
    void navigate('/managers', { replace: true })
  }} />
}
