import { createContextSigner, type VerifiedContext } from '@roommate/service-runtime/request-context';
import type { UUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Code, ConnectError, createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-node';
import { AuthenticationService } from '@roommate-contracts/authentication';
import { internalUrl } from '@roommate/service-runtime/node';

@Injectable()
export class AuthenticationClient {
  private readonly signer = createContextSigner('accounts');
  assertConfigured():void {
    internalUrl(process.env.AUTHENTICATION_RPC_URL ?? process.env.AUTH_RPC_URL,'AUTHENTICATION_RPC_URL');
  }
  private client() {
    return createClient(AuthenticationService,createConnectTransport({
      baseUrl:internalUrl(process.env.AUTHENTICATION_RPC_URL ?? process.env.AUTH_RPC_URL,'AUTHENTICATION_RPC_URL'),
      httpVersion:'1.1',useBinaryFormat:true,readMaxBytes:16384,writeMaxBytes:16384,
    }));
  }

  private async options(context: VerifiedContext) {
    return { timeoutMs: 5000, headers: { authorization: `Bearer ${await this.signer.delegate('authentication', context)}` } };
  }

  async ensurePasswordCredential(accountUuid:UUID,registrationUuid:UUID,password:string, context: VerifiedContext) {
    const result=await this.client().ensurePasswordCredential({accountUuid,registrationUuid,password},await this.options(context));
    if (result.accountUuid!==accountUuid || result.credentialVersion!==1) {
      throw new ConnectError('Invalid credential provisioning response.',Code.Unavailable);
    }
    return result;
  }

  async ensureOAuthIdentity(accountUuid: UUID, registrationUuid: UUID, provider: 'google', subject: string, context: VerifiedContext) {
    const result = await this.client().ensureOAuthIdentity({ accountUuid, registrationUuid, provider, subject }, await this.options(context));
    if (result.accountUuid !== accountUuid) throw new ConnectError('Invalid identity provisioning response.', Code.Unavailable);
  }

  async activateRegistration(accountUuid: UUID, registrationUuid: UUID, context: VerifiedContext) {
    const result = await this.client().activateRegistration({ accountUuid, registrationUuid }, await this.options(context));
    if (result.accountUuid !== accountUuid) throw new ConnectError('Invalid activation response.', Code.Unavailable);
  }

  async issuePasswordReset(accountUuid: UUID, tokenHash: string, context: VerifiedContext) {
    const result = await this.client().issuePasswordReset({ accountUuid, tokenHash }, await this.options(context));
    return result.issued;
  }

  async resetPassword(accountUuid: UUID, tokenHash: string, password: string, context: VerifiedContext) {
    await this.client().resetPassword({ accountUuid, tokenHash, password }, await this.options(context));
  }
}
