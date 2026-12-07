import { useCallback, useEffect, useRef, useState } from 'react'
import { Account } from './Account'
import type { ReactNode } from 'react'
import { logout, readSession, SessionContext, type SessionState, type SignOutScope } from './browser-session'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: 'loading', account: null })
  const active = useRef<Account | null>(null)
  const request = useRef<AbortController | undefined>(undefined)

  const signOut = useCallback(async (scope?: SignOutScope) => {
    await logout(scope)
    request.current?.abort()
    active.current?.dispose()
    active.current = null
    setSession({ status: 'signed-out', account: null })
  }, [])

  const refresh = useCallback(async () => {
    request.current?.abort()
    request.current = new AbortController()
    const { signal } = request.current
    try {
      const result = await readSession(signal)
      if (signal.aborted) return false
      if (result.status === 'signed-in') {
        if (active.current?.accountUuid === result.account.accountUuid) active.current.updateSession(result.account)
        else {
          active.current?.dispose()
          active.current = new Account(result.account)
        }
        setSession({ status: 'signed-in', account: active.current })
      } else {
        active.current?.dispose()
        active.current = null
        setSession(result)
      }
      return result.status === 'signed-in'
    } catch {
      if (!signal.aborted) {
        active.current?.dispose()
        active.current = null
        setSession({ status: 'unavailable', account: null })
      }
      return false
    } finally {
      if (request.current?.signal === signal) request.current = undefined
    }
  }, [])

  useEffect(() => {
    const updates = new BroadcastChannel('account-email-changes')
    updates.onmessage = () => active.current?.emails.invalidate()
    const refreshOnReturn = () => {
      if (!request.current) void refresh()
    }
    void refresh()
    window.addEventListener('focus', refreshOnReturn)
    window.addEventListener('pageshow', refreshOnReturn)
    return () => {
      updates.close()
      active.current?.dispose()
      active.current = null
      request.current?.abort()
      window.removeEventListener('focus', refreshOnReturn)
      window.removeEventListener('pageshow', refreshOnReturn)
    }
  }, [refresh])

  function retry() {
    setSession({ status: 'loading', account: null })
    return refresh()
  }

  return <SessionContext.Provider value={{ ...session, refresh: session.status === 'unavailable' ? retry : refresh, logout: signOut }}>{children}</SessionContext.Provider>
}
