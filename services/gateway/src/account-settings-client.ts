import { createContextSigner } from '@roommate/service-runtime/request-context';
import { HttpException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { internalUrl } from '@roommate/service-runtime/node';

@Injectable()
export class AccountSettingsClient {
  private readonly signer = createContextSigner('gateway');

  async permissionsFor(accountUuid: string): Promise<string[]> {
    const result = await this.request('GET', 'permissions', accountUuid);
    if (!Array.isArray(result?.permissions) || !result.permissions.every((grant: unknown) => typeof grant === 'string')) {
      throw new ServiceUnavailableException('Account permissions are unavailable.');
    }
    return result.permissions;
  }

  async request(method: 'GET' | 'POST' | 'PATCH' | 'PUT', path: string, accountUuid?: string, body?: unknown) {
    let response: Response;
    try {
      const origin = internalUrl(process.env.ACCOUNTS_HTTP_URL, 'ACCOUNTS_HTTP_URL');
      const context = accountUuid === undefined
        ? await this.signer.service('accounts')
        : await this.signer.actor('accounts', accountUuid);
      response = await fetch(`${origin}/internal/account-settings/${path}`, {
        method, redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${context}`,
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ServiceUnavailableException('Account settings are temporarily unavailable.');
    }
    if (response.status === 204) return;
    const data = await response.json().catch(() => null);
    if (response.status === 200 && data) return data;
    if ([400, 401, 403, 404, 409, 410].includes(response.status) && typeof data?.message === 'string') {
      throw new HttpException(data.message, response.status);
    }
    throw new ServiceUnavailableException('The account request could not be completed. Try again.');
  }
}
