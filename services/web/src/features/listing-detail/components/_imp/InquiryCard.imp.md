# InquiryCard

## Metadata

- Status: `in-progress`
- Updated: 2026-12-12
- File: `InquiryCard.tsx`

## Purpose

Give the renter a clear price, availability summary, lease summary, and contact path.
This unit includes the rent, monthly estimate, tour button, message button, Apply action, verification line, and, for managed listings, the business link, plus a Report listing button.

## Usage

```tsx
<InquiryCard listing={listing} onContact={setContact} reported={reported} onReport={openReport} />
```

`onContact` receives `tour` or `message`. The parent owns the contact dialog.
`onReport` opens the parent's report dialog. `reported` is the report number, or an empty string before a report is sent.

## Requirements and behavior

- [x] Display base rent separately from the estimated monthly total.
- [x] Calculate the estimate through the shared CostBreakdown rule.
- [x] Format the fixture date as a local calendar date.
- [x] Replace an unconfirmed availability date with an explicit status.
- [x] Disable both contact actions for paused listings or denied contact permission.
- [x] Link Apply to `/listings/{id}/apply` with a router `Link`; disable it under the same conditions as the contact actions. The apply route requires a session, so signed-out renters see the sign-in page there.
- [x] Show the reason next to disabled controls.
- [x] Replace the verification claim when authorization is expired.
- [x] Show Managed by with a router `Link` to the public `/business/{id}` profile when the listing has a `businessId` that matches a business.
- [x] Show Report listing at the bottom of the card. After a report, show `Reported · {number}` and ignore further clicks until refresh (SRS Feature 33, UC-3.5; prototype checklist item 2.23).
- [ ] Future change: decide whether a managed sublet's message button says Message the property manager instead of Message the household. The Capitol Hill sublet currently says household.
- [ ] Derive permissions and verification freshness from production services.
- [ ] Create real tour requests and authorized conversations.

## Design

The panel aligns with the photo on desktop and follows it on mobile.
The tour button uses the primary color. The message button uses an outline.
The component emits actions only. It does not submit forms or infer permissions.
Apply and Managed by navigate in-app through React Router without a document reload.
The fixture marks its authorization record as current or expired.
Report listing is a small underlined text button. After a report it uses `aria-disabled` instead of `disabled`, so focus can return to it when the dialog closes.

## Testing and acceptance

- [x] The sample shows $1,180 and an estimated $1,265 monthly total.
- [x] A paused or blocked fixture disables both actions and explains why.
- [x] Unconfirmed availability displays no old date as current.
- [x] Expired authorization displays no verified claim.
- [x] Both enabled actions open their corresponding local preview.
- [x] Report listing opens the report dialog; after submitting it reads Reported · RPT-2041 and does not reopen the dialog.

## Limitations and open questions

Authorization expiry rules and service timestamps remain TBD.
The unknown-total copy indicates that at least one recurring cost is missing.
Tour types and appointment slots are absent, so the mockup makes no slot-availability claim.

## Completion checklist

- [x] Card presentation and fixture permissions exist.
- [x] Browser acceptance checks pass.
- [ ] Production permissions and contact flows exist.
