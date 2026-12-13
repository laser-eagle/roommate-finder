# SavedHomes

## Metadata

- Status: `complete`
- Scope: shared session favorite state, scoped to the signed-in account
- Updated: 2026-12-12
- File: `useSavedHomes.ts`

## Purpose and usage

```tsx
const savedHomes = useSavedHomes() // { savedIds, toggleSaved }
<SiteHeader savedCount={savedHomes.savedIds.length} />
<DiscoveryView page="saved" {...savedHomes} />
```

`useSavedHomes()` returns the exported `SavedHomes` type: `savedIds` and `toggleSaved(id)`.
App calls it once and passes the value as props to SiteHeader (count), DiscoveryView, and ListingDetailView, so every page shares one collection.

## Requirements and design

- [x] Store distinct string IDs under `roommate-finder:saved-homes:{accountUuid}` when signed in, or `roommate-finder:saved-homes` when not.
- [x] Switch to the matching collection when the session account changes.
- [x] Support reversible save and unsave actions.
- [x] Keep the active page usable when session storage fails.
- [x] Supply the aggregate count to SiteHeader.

The hook reads the account from `useSession`. It keeps a React state pair of storage key and IDs.
When the key changes, it reads the new key's stored collection instead of carrying IDs across accounts.
An effect writes each change to the current key. Malformed or missing values read as an empty collection.

## Decisions

- Per-account keys keep each account's saved homes separate within the same browser session. The older Ballard-only fallback key is no longer read.

## Testing and acceptance

- [x] Saving Green Lake in its detail page adds it to Saved and increments the header count.
- [x] Unsave removes Green Lake from the list and restores the prior count.
- [ ] Signing in as a different account shows that account's saved homes, not the previous one's.

## Limitations

This is session persistence, not an authenticated favorites service.
Homes saved while signed out stay under the unscoped key and do not move to the account on sign-in.
Storage denial preserves changes in memory until the document reloads. Cross-tab synchronization is outside this scope.
