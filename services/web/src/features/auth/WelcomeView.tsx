import { useEffect } from 'react'
import { Link } from 'react-router'
import { useSession } from '../accounts/browser-session'
import './WelcomeView.css'

export function WelcomeView() {
  const { account, status } = useSession()
  useEffect(() => {
    const previous = document.title
    document.title = 'Welcome | Roommate Finder'
    return () => { document.title = previous }
  }, [])
  return <main id="main-content" tabIndex={-1} className="container welcome-main">
    <section className="welcome-intro" aria-labelledby="welcome-heading">
      <h1 id="welcome-heading">Welcome to Roommate Finder</h1>
      <p className="welcome-lead">Roommate Finder is a housing and roommate-finding platform designed to support students, renters, landlords, and property managers within a campus-centered housing network.</p>
      <p className="muted">It focuses on students searching for off-campus housing near their university. Students may need a place to live, already have a place and need a roommate, or want to form a roommate group before searching for housing together.</p>
      {status !== 'loading' && <div className="welcome-actions">
        {account
          ? <Link className="button button-primary" to="/listings">Browse homes</Link>
          : <><Link className="button button-primary" to="/signup">Sign up</Link><Link className="button" to="/login">Log in</Link></>}
      </div>}
    </section>
  </main>
}
