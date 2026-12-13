import { createContextSigner } from '@roommate/service-runtime/request-context';
import { HttpException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { internalUrl } from '@roommate/service-runtime/node';

@Injectable()
export class AccountsRegistration {
  private readonly signer = createContextSigner('gateway');
  async post(path: '' | '/verify-email' | '/oauth' | '/forgot-password' | '/reset-password', body: unknown, expected: 200 | 202, key?: string): Promise<unknown> {
    let response: Response;
    try {
      const url = internalUrl(process.env.ACCOUNTS_HTTP_URL, 'ACCOUNTS_HTTP_URL');
      response = await fetch(`${url}/registration${path}`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${await this.signer.service('accounts')}`,
          ...(key ? { 'idempotency-key': key } : {}),
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ServiceUnavailableException('Registration service is unavailable.');
    }

    const messages: Record<number, string> = {
      400: 'Invalid registration details.',
      409: 'Registration conflicts with an existing request or account.',
      410: 'The registration request or verification link is no longer valid.',
    };
    if (messages[response.status]) throw new HttpException(messages[response.status], response.status);
    if (response.status !== expected) throw new ServiceUnavailableException('Registration could not be completed. Please try again.');
    return response.json().catch(() => { throw new ServiceUnavailableException('Invalid response from registration service.'); });
  }
}
