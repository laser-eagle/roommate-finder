import type { INestApplication } from '@nestjs/common';
import { connectNodeAdapter } from '@connectrpc/connect-node';
import { AuthenticationService } from '@roommate-contracts/authentication';
import { authenticationRpcAccess } from './authentication-rpc-policy.js';
import { CredentialProvisioner } from './credential-provisioner.js';
import { RegistrationPrincipal } from './registration-principal.js';
import { PasswordSessions } from './password-sessions.js';
import { PasswordRecovery } from './password-recovery.js';

export function configureAuthenticationRpc(app:INestApplication,env:NodeJS.ProcessEnv=process.env):void {
  const credentials=app.get(CredentialProvisioner);
  const principal = app.get(RegistrationPrincipal);
  const sessions = app.get(PasswordSessions);
  const recovery = app.get(PasswordRecovery);
  const handler=connectNodeAdapter({
    interceptors: [authenticationRpcAccess(env)],
    grpc:false,grpcWeb:false,connect:true,readMaxBytes:16384,writeMaxBytes:16384,
    routes:router=>router.service(AuthenticationService,{
      async ensurePasswordCredential(request,context) {
        return credentials.ensure(request.accountUuid,request.registrationUuid,request.password,context.signal);
      },
      async ensureOAuthIdentity(request) {
        return principal.ensureOAuth(request.accountUuid, request.registrationUuid, request.provider, request.subject);
      },
      async activateRegistration(request) {
        return principal.activate(request.accountUuid, request.registrationUuid);
      },
      async createPasswordSession(request, context) {
        return sessions.create(request.accountUuid, request.password, request.previousToken, context.signal);
      },
      async getSession(request) {
        return sessions.get(request.token);
      },
      async issuePasswordReset(request) {
        return { issued: await recovery.issue(request.accountUuid, request.tokenHash) };
      },
      async resetPassword(request, context) {
        await recovery.reset(request.accountUuid, request.tokenHash, request.password, context.signal);
        return {};
      },
      async revokeSession(request) {
        await sessions.revoke(request.token);
        return {};
      },
      async revokeAllSessions(request) {
        await sessions.revokeAll(request.token);
        return {};
      },
    }),
  });
  // Mount before Nest's JSON parser so binary Protobuf streams reach Connect intact.
  app.use((request:any,response:any,next:()=>void)=>{
    if (request.url?.startsWith('/roommate.v1.AuthenticationService/')) handler(request,response);
    else next();
  });
}
