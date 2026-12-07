import { createContextSigner } from '@roommate/service-runtime/request-context';
import { HttpException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Code, ConnectError, createClient, type CallOptions, type Client } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-node';
import { AuthenticationService } from '@roommate-contracts/authentication';
import { internalUrl, parseUuid } from '@roommate/service-runtime/node';

export const browserSessionCookie = 'roommate_session';
export const browserTokenPattern = /^[A-Za-z0-9_-]{43}$/;
const maxSessionLifetimeSeconds = 30 * 24 * 60 * 60;

export interface SessionAccount {
  accountUuid: string;
  email: string;
  emailVerified: boolean;
}

@Injectable()
export class BrowserSessions {
  private readonly signer = createContextSigner('gateway');
  async login(email: string, password: string, previousToken?: string) {
    const account = await this.findAccount({ email });
    const result = await this.callAuth((client, options) => client.createPasswordSession({
      accountUuid: account?.accountUuid ?? '', password, previousToken,
    }, options));
    if (!account || !browserTokenPattern.test(result.token) || result.lifetimeSeconds < 1 || result.lifetimeSeconds > maxSessionLifetimeSeconds) {
      throw new ServiceUnavailableException('Invalid sign-in response.');
    }
    return result;
  }

  async current(token: string | undefined): Promise<SessionAccount> {
    const accountUuid = await this.requireAccountUuid(token);
    const account = await this.findAccount({ accountUuid });
    if (!account || account.accountUuid !== accountUuid) throw new UnauthorizedException('Sign in to continue.');
    return account;
  }

  async requireAccountUuid(token: string | undefined): Promise<string> {
    if (!token) throw new UnauthorizedException('Sign in to continue.');
    const { accountUuid } = await this.callAuth((client, options) => client.getSession({ token }, options));
    return accountUuid;
  }

  async logout(token: string | undefined) {
    if (token) await this.callAuth((client, options) => client.revokeSession({ token }, options));
  }

  async logoutAll(token: string | undefined) {
    if (!token) throw new UnauthorizedException('Sign in to continue.');
    await this.callAuth((client, options) => client.revokeAllSessions({ token }, options));
  }

  private async findAccount(selector: { email: string } | { accountUuid: string }): Promise<SessionAccount | null> {
    try {
      const url = internalUrl(process.env.ACCOUNTS_HTTP_URL, 'ACCOUNTS_HTTP_URL');
      const context = 'accountUuid' in selector
        ? await this.signer.actor('accounts', selector.accountUuid)
        : await this.signer.service('accounts');
      const response = await fetch(`${url}/internal/session-account`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3500),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${context}` },
        body: JSON.stringify(selector),
      });
      if (!response.ok) throw new Error('Account lookup failed.');
      const { account } = await response.json();
      if (account === null) return null;
      if (typeof account?.email !== 'string' || typeof account.emailVerified !== 'boolean') throw new Error('Invalid account response.');
      return { accountUuid: parseUuid(account.accountUuid), email: account.email, emailVerified: account.emailVerified };
    } catch {
      throw new ServiceUnavailableException('Account lookup is temporarily unavailable.');
    }
  }

  private async callAuth<T>(call: (client: Client<typeof AuthenticationService>, options: CallOptions) => Promise<T>): Promise<T> {
    try {
      const client = createClient(AuthenticationService, createConnectTransport({
        baseUrl: internalUrl(process.env.AUTHENTICATION_RPC_URL ?? process.env.AUTH_RPC_URL, 'AUTHENTICATION_RPC_URL'), httpVersion: '1.1', useBinaryFormat: true,
        readMaxBytes: 16384, writeMaxBytes: 16384,
      }));
      return await call(client, { timeoutMs: 5000, headers: { authorization: `Bearer ${await this.signer.service('authentication')}` } });
    } catch (error) {
      if (error instanceof ConnectError && error.code === Code.Unauthenticated) throw new UnauthorizedException('Sign-in credentials or session are invalid.');
      if (error instanceof ConnectError && error.code === Code.ResourceExhausted) throw new HttpException('Sign-in is busy. Try again shortly.', 429);
      throw new ServiceUnavailableException('Authentication is temporarily unavailable.');
    }
  }
}
