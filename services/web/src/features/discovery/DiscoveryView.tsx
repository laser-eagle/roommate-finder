import { useEffect } from 'react'
import { HomesBrowse } from './HomesBrowse'
import { RoommatesBrowse } from './RoommatesBrowse'
import { CommunityFeed } from './CommunityFeed'
import type { SavedHomes } from './useSavedHomes'
import './DiscoveryView.css'

export function DiscoveryView({ page, savedIds, toggleSaved }: SavedHomes & { page: 'listings' | 'saved' | 'roommates' | 'community' }) {
  useEffect(() => {
    const previous = document.title
    const title = { listings: 'Find a home', saved: 'Saved homes', roommates: 'Find a roommate', community: 'Community' }[page]
    document.title = `${title} | Roommate Finder`
    return () => { document.title = previous }
  }, [page])
  return <main id="main-content" tabIndex={-1} className="container discovery-main">
    {page === 'roommates' ? <RoommatesBrowse /> : page === 'community' ? <CommunityFeed /> : <HomesBrowse savedOnly={page === 'saved'} savedIds={savedIds} onSave={toggleSaved} />}
  </main>
}
