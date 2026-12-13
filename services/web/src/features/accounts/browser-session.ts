import { createContext, useContext } from 'react'
import { isCreateListingPath } from '../listing-create/route'

import type { Account, AccountIdentity } from './Account'

export type SessionState<T = Account> = { status: 'loading' | 'signed-out' | 'unavailable'; account: null }
  | { status: 'signed-in'; account: T }
export type SignOutScope = 'this-device' | 'all-devices'

export const SessionContext = createContext<SessionState & { refresh: () => Promise<boolean>; logout: (scope?: SignOutScope) => Promise<void> }>({
  status: 'loading', account: null, refresh: async () => false, logout,
})

export function useSession() {
  return useContext(SessionContext)
}

export async function readSession(signal: AbortSignal): Promise<SessionState<AccountIdentity>> {
  const response = await fetch('/api/auth/session', { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) })
  if (response.status === 401) return { status: 'signed-out', account: null }
  if (!response.ok) throw new Error('Could not check sign-in.')
  const account = await response.json()
  if (typeof account?.accountUuid !== 'string' || typeof account.email !== 'string' || typeof account.emailVerified !== 'boolean') throw new Error('Invalid session response.')
  return { status: 'signed-in', account: { ...account, permissions: Array.isArray(account.permissions) ? account.permissions : [] } }
}

export async function login(email: string, password: string): Promise<void> {
  const response = await fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(12_000), body: JSON.stringify({ email, password }),
  }).catch(() => null)
  if (response?.status === 204) return
  if (response?.status === 400 || response?.status === 401) {
    throw new Error('Could not sign in. Check your email and password, then try again.')
  }
  throw new Error('Sign-in is temporarily unavailable. Please try again.')
}

export async function logout(scope: SignOutScope = 'this-device'): Promise<void> {
  const path = scope === 'all-devices' ? '/api/auth/logout-all' : '/api/auth/logout'
  const response = await fetch(path, { method: 'POST', signal: AbortSignal.timeout(8_000) }).catch(() => null)
  if (response?.status === 401) throw new Error('Sign in again to sign out of all devices.')
  if (response?.status !== 204) throw new Error('Sign-out did not finish. Please try again.')
}

export function isPrivatePath(path: string): boolean {
  return /^\/(account|saved|managers|shortlist|applications|household|admin)(\/|$)/i.test(path)
    || /^\/listings\/[^/]+\/apply\/?$/i.test(path) || isCreateListingPath(path.toLowerCase())
}

function appPagePath(url: URL): string | null {
  if (url.origin !== window.location.origin) return null
  const path = url.pathname
  if (isPrivatePath(path) || path === '/' || /^\/listings(?:\/|$)/i.test(path) || /^\/(roommates|community)\/?$/i.test(path)) {
    return url.pathname + url.search + url.hash
  }
  return null
}

function returnPage(): string | null {
  const current = new URL(window.location.href)
  const source = appPagePath(current)
  if (source) return source
  const next = current.searchParams.get('next')
  if (!next) return null
  try {
    return appPagePath(new URL(next, current.origin))
  } catch {
    return null
  }
}

export function loginDestination(): string {
  return returnPage() ?? '/account/personal'
}

export function authPageHref(path: '/login' | '/signup' | '/forgot-password'): string {
  const next = returnPage()
  return next ? path + '?' + new URLSearchParams({ next }) : path
}
