import { useEffect } from 'react'
import type { ManagedListing } from '../managers/managers.mock'
import { ListingForm } from './ListingForm'
import './CreateListingPage.css'

export function CreateListingPage({ onSave }: { onSave: (listing: ManagedListing) => void }) {
  useEffect(() => {
    const previous = document.title
    document.title = 'Create Listing | Roommate Finder'
    return () => { document.title = previous }
  }, [])

  return <main id="main-content" className="container create-listing-page" tabIndex={-1}>
    <h1>Create Listing</h1>
    <ListingForm onSave={onSave} cancelHref="/listings" />
  </main>
}
