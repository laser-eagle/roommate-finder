import { createContextSigner } from '@roommate/service-runtime/request-context';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Code, ConnectError, createClient, type CallOptions, type Client } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-node';
import { ProfilesService } from '@roommate-contracts/profiles';
import { internalUrl } from '@roommate/service-runtime/node';

@Injectable()
export class ProfileSettingsClient {
  private readonly signer = createContextSigner('gateway');

  getName(accountUuid: string) {
    return this.call(accountUuid, (client, options) => client.getPersonalProfileName({ accountUuid }, options));
  }

  async updateName(accountUuid: string, fullName: unknown) {
    if (typeof fullName !== 'string' || /[\uD800-\uDFFF]/u.test(fullName)) throw new BadRequestException('Invalid full name.');
    const result = await this.call(accountUuid, (client, options) => client.updatePersonalProfileName({ accountUuid, fullName }, options));
    return { fullName: result.fullName };
  }

  private async call<T>(actor: string, invoke: (client: Client<typeof ProfilesService>, options: CallOptions) => Promise<T>) {
    try {
      const client = createClient(ProfilesService, createConnectTransport({
        baseUrl: internalUrl(process.env.PROFILES_RPC_URL, 'PROFILES_RPC_URL'), httpVersion: '1.1', useBinaryFormat: true,
      }));
      return await invoke(client, {
        timeoutMs: 3000, headers: { authorization: `Bearer ${await this.signer.actor('profiles', actor)}` },
      });
    } catch (error) {
      if (error instanceof ConnectError) {
        switch (error.code) {
          case Code.Unauthenticated: throw new UnauthorizedException('Sign in to continue.');
          case Code.PermissionDenied: throw new ForbiddenException('Profile permission denied.');
          case Code.InvalidArgument: throw new BadRequestException('Invalid profile details.');
          case Code.NotFound: throw new NotFoundException('Personal profile not found.');
        }
      }
      throw new ServiceUnavailableException('Profile settings are temporarily unavailable.');
    }
  }
}
