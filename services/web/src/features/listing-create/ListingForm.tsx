import { Link } from 'react-router'
import { useState, type FormEvent } from 'react'
import type { ManagedListing } from '../managers/managers.mock'
import './ListingForm.css'

export function ListingForm({ listing, onSave, cancelHref }: {
  listing?: ManagedListing | null
  onSave: (listing: ManagedListing) => void
  cancelHref?: string
}) {
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title')).trim()
    const neighborhood = String(data.get('neighborhood')).trim()
    if (!title || !neighborhood) {
      setError('Enter a listing name and neighborhood.')
      return
    }
    onSave({
      id: listing?.id ?? `draft-${crypto.randomUUID()}`,
      title,
      neighborhood,
      type: String(data.get('type')) as ManagedListing['type'],
      rent: Math.round(Number(data.get('rent')) * 100),
      available: String(data.get('available')),
      status: listing?.status ?? 'Draft',
      photo: listing?.photo ?? null,
    })
  }

  return <form className="listing-form" onSubmit={submit}>
    <label>Listing name
      <input name="title" required maxLength={80} defaultValue={listing?.title} placeholder="Ballard private room" />
    </label>
    <label>Neighborhood and city
      <input name="neighborhood" required maxLength={80} defaultValue={listing?.neighborhood} placeholder="Ballard, Seattle" />
    </label>
    <label>Listing type
      <select name="type" defaultValue={listing?.type ?? 'Private room'}>
        <option>Private room</option><option>Apartment</option><option>Sublet</option>
      </select>
    </label>
    <div className="listing-form-row">
      <label>Monthly base rent ($)
        <input name="rent" type="number" required min="1" max="100000" step="0.01" defaultValue={listing ? listing.rent / 100 : undefined} placeholder="1180" />
      </label>
      <label>Available from
        <input name="available" type="date" required defaultValue={listing?.available} />
      </label>
    </div>
    <p className="small muted">Review fees, utilities, photos, and listing authorization before publishing.</p>
    {error && <p role="alert" className="small">{error}</p>}
    <div className="listing-form-actions">
      <button className="button button-primary" type="submit">{listing ? 'Save changes' : 'Save draft'}</button>
      {cancelHref && <Link className="button" to={cancelHref}>Cancel</Link>}
    </div>
  </form>
}
