import { useEffect, useState } from 'react'
import { useSession } from '../accounts/browser-session'

const storagePrefix = 'roommate-finder:saved-homes'

function readSavedHomes(storageKey: string): string[] {
  try {
    const stored = sessionStorage.getItem(storageKey)
    if (stored) {
      const ids: unknown = JSON.parse(stored)
      if (Array.isArray(ids)) return [...new Set(ids.filter((id): id is string => typeof id === 'string'))]
    }
    return []
  } catch { return [] }
}

export interface SavedHomes {
  savedIds: string[]
  toggleSaved: (id: string) => void
}

export function useSavedHomes(): SavedHomes {
  const { account } = useSession()
  const storageKey = account ? `${storagePrefix}:${account.accountUuid}` : storagePrefix
  const [saved, setSaved] = useState(() => ({ key: storageKey, ids: readSavedHomes(storageKey) }))
  const savedIds = saved.key === storageKey ? saved.ids : readSavedHomes(storageKey)
  useEffect(() => {
    if (saved.key !== storageKey) return
    try { sessionStorage.setItem(storageKey, JSON.stringify(saved.ids)) } catch { /* Current page remains usable. */ }
  }, [saved, storageKey])

  function toggleSaved(id: string) {
    setSaved((current) => {
      const ids = current.key === storageKey ? current.ids : readSavedHomes(storageKey)
      return { key: storageKey, ids: ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id] }
    })
  }
  return { savedIds, toggleSaved }
}
