import { useState } from 'react'
import { ListingForm } from '../listing-create/ListingForm'
import { PreviewDialog } from '../../components/PreviewDialog/PreviewDialog'
import type { Inquiry, ManagedListing, ManagerDialog as DialogState, Tour } from './managers.mock'

export function ManagerDialog({ dialog, listings, onClose, onSaveListing, onReply, onConfirmTour }: {
  dialog: DialogState
  listings: ManagedListing[]
  onClose: () => void
  onSaveListing: (listing: ManagedListing) => void
  onReply: (inquiryId: string, reply: string) => void
  onConfirmTour: (tourId: string) => void
}) {
  if (dialog.type === 'listing') return <PreviewDialog title={dialog.listing ? 'Edit listing' : 'Create listing draft'} onClose={onClose}>
    <p className="small muted">{dialog.listing ? 'Update the listing details.' : 'Enter the listing details to create a draft.'}</p>
    <ListingForm listing={dialog.listing} onSave={onSaveListing} />
  </PreviewDialog>
  if (dialog.type === 'inquiry') return <InquiryPreview inquiry={dialog.inquiry} home={listings.find((listing) => listing.id === dialog.inquiry.listingId)?.title ?? 'Listing unavailable'} onClose={onClose} onReply={onReply} />
  return <TourPreview tour={dialog.tour} home={listings.find((listing) => listing.id === dialog.tour.listingId)?.title ?? 'Listing unavailable'} onClose={onClose} onConfirm={onConfirmTour} />
}

function InquiryPreview({ inquiry, home, onClose, onReply }: { inquiry: Inquiry; home: string; onClose: () => void; onReply: (id: string, reply: string) => void }) {
  const [reply, setReply] = useState(inquiry.reply)
  const [error, setError] = useState('')
  return <PreviewDialog title={`Inquiry from ${inquiry.name}`} onClose={onClose}>
    <p className="small muted">{home} · {inquiry.received}</p>
    <blockquote className="manager-message">{inquiry.message}</blockquote>
    <form onSubmit={(event) => { event.preventDefault(); if (!reply.trim()) { setError('Enter a reply before sending.'); return } onReply(inquiry.id, reply.trim()) }}>
      <label>Your reply<textarea required maxLength={1000} value={reply} onChange={(event) => { setReply(event.target.value); setError('') }} placeholder="Enter your reply" /></label>
      {error && <p className="small" role="alert">{error}</p>}
      <button className="button button-primary" type="submit">Send reply</button>
    </form>
  </PreviewDialog>
}

function TourPreview({ tour, home, onClose, onConfirm }: { tour: Tour; home: string; onClose: () => void; onConfirm: (id: string) => void }) {
  return <PreviewDialog title={`Tour ${tour.confirmed ? 'details' : 'request'}: ${tour.name}`} onClose={onClose}>
    <p className="small muted">{home}</p>
    <dl className="manager-tour-details"><div><dt>Date</dt><dd>{tour.date}</dd></div><div><dt>Time</dt><dd>{tour.time}</dd></div><div><dt>Tour type</dt><dd>{tour.mode}</dd></div><div><dt>Status</dt><dd>{tour.confirmed ? 'Confirmed' : 'Awaiting confirmation'}</dd></div></dl>
    <button className="button button-primary manager-dialog-action" onClick={() => tour.confirmed ? onClose() : onConfirm(tour.id)}>{tour.confirmed ? 'Close' : 'Confirm tour'}</button>
  </PreviewDialog>
}
