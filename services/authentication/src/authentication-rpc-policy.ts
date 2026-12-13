import { type Interceptor } from '@connectrpc/connect';
import { AuthenticationService } from '@roommate-contracts/authentication';
import { rpcAccess } from '@roommate/service-runtime/rpc-access';

const bindings = {
  ensurePasswordCredential: ['Credential', 'ensurePassword'],
  ensureOAuthIdentity: ['Credential', 'ensureOAuthIdentity'],
  activateRegistration: ['RegistrationPrincipal', 'activate'],
  createPasswordSession: ['BrowserSession', 'create'],
  getSession: ['BrowserSession', 'resolve'],
  revokeSession: ['BrowserSession', 'revoke'],
  revokeAllSessions: ['BrowserSession', 'revoke'],
  issuePasswordReset: ['Credential', 'issuePasswordReset'],
  resetPassword: ['Credential', 'resetPassword'],
} as const satisfies Record<keyof typeof AuthenticationService.method, readonly [string, string]>;

export function authenticationRpcAccess(env: NodeJS.ProcessEnv): Interceptor {
  return rpcAccess('authentication', env, { serviceName: AuthenticationService.typeName, bindings });
}
