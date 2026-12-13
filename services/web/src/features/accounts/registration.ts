import { fromJson, RegistrationResponseSchema } from '@roommate-contracts/accounts'
import type { RegistrationRequest } from '@roommate-contracts/accounts'

type SignupDetails = Pick<RegistrationRequest, 'fullName' | 'email' | 'password' | 'roles'>

const retryMessage = 'Registration is temporarily unavailable. Try again with the same details.'
const errors: Record<number, string> = {
  400: 'Check your name, email, password, and roles, then try again.',
  409: 'If your signup is still in progress, wait a moment and retry with the same details.',
  410: 'This registration request expired. Submit the form to start a new request.',
}

export async function register(details: SignupDetails, key: string): Promise<void> {
  const response = await fetch('/api/registration', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(details),
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  }).catch(() => { throw new Error(retryMessage) })

  if (response.status !== 202) {
    throw new Error(errors[response.status] ?? retryMessage, { cause: response.status })
  }

  const result = await response.json()
    .then((body) => fromJson(RegistrationResponseSchema, body))
    .catch(() => { throw new Error(retryMessage) })
  if (result.status !== 'pending_activation' || !result.uuid || !result.accountUuid || !result.personalProfileUuid) {
    throw new Error(retryMessage)
  }
}

export async function googleSignupEnabled(signal: AbortSignal): Promise<boolean> {
  const response = await fetch('/api/registration/options', { signal });
  return response.ok && (await response.json()).google === true;
}

export async function startGoogleSignup(roles: string[]): Promise<string> {
  const response = await fetch('/api/registration/oauth/google', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roles }), signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Could not start Google sign-up. Please try again.');
  const { authorizationUrl } = await response.json();
  if (typeof authorizationUrl !== 'string' || new URL(authorizationUrl).origin !== 'https://accounts.google.com') {
    throw new Error('Invalid Google sign-up response.');
  }
  return authorizationUrl;
}

export async function activateEmail(token: string): Promise<void> {
  const unavailable = 'Could not activate your account. Try the same link again.';
  const response = await fetch('/api/registration/verify-email', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }), signal: AbortSignal.timeout(15_000),
  }).catch(() => { throw new Error(unavailable); });
  if (response.status === 400 || response.status === 410) throw new Error('This verification link is invalid or expired.');
  if (!response.ok || (await response.json().catch(() => null))?.status !== 'active') throw new Error(unavailable);
}
