import { accountOperations } from './generated-account-operations.ts'
import { PermissionDeniedError } from './permission.ts'

export interface AccountEmail {
  uuid: string
  email: string
  verified: boolean
  primary: boolean
  canResend: boolean
}

async function request(path: string, init: RequestInit = {}) {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(18_000)]) : AbortSignal.timeout(18_000),
  })
  if (response.status === 403) throw new PermissionDeniedError()
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(typeof error?.message === 'string' ? error.message : 'The account request failed. Try again.')
  }
  return response
}

export async function listAccountEmails(signal: AbortSignal): Promise<AccountEmail[]> {
  const response = await request(accountOperations.loadEmails.path, { method: accountOperations.loadEmails.method, signal })
  const { emails } = await response.json()
  return emails
}

export async function updateName(fullName: string): Promise<string> {
  const operation = accountOperations.setFullName
  const response = await request(operation.path, { method: operation.method, body: JSON.stringify({ fullName }) })
  const saved = await response.json()
  if (typeof saved?.fullName !== 'string') throw new Error('Invalid name response.')
  return saved.fullName
}

export async function addAccountEmail(email: string): Promise<void> {
  const operation = accountOperations.addEmail
  await request(operation.path, { method: operation.method, body: JSON.stringify({ email }) })
}

export async function makePrimaryEmail(uuid: string): Promise<void> {
  const operation = accountOperations.makePrimaryEmail
  const path = operation.path.replace('{emailUuid}', () => encodeURIComponent(uuid))
  await request(path, { method: operation.method })
}

export async function verifyAddedEmail(token: string): Promise<void> {
  const operation = accountOperations.verifyAddedEmail
  await request(operation.path, { method: operation.method, body: JSON.stringify({ token }) })
}
