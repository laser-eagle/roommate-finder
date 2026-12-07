import { createContextSigner, type VerifiedContext } from '@roommate/service-runtime/request-context';
import type {UUID} from 'node:crypto';
import {Injectable} from '@nestjs/common';
import {createClient} from '@connectrpc/connect';
import {createConnectTransport} from '@connectrpc/connect-node';
import {ProfilesService} from '@roommate-contracts/profiles';
import {internalUrl,parseUuid} from '@roommate/service-runtime/node';

@Injectable()
export class ProfilesClient {
  private readonly signer = createContextSigner('accounts');
  assertConfigured():void {
    internalUrl(process.env.PROFILES_RPC_URL,'PROFILES_RPC_URL');
  }
  private client() {
    return createClient(ProfilesService,createConnectTransport({
      baseUrl:internalUrl(process.env.PROFILES_RPC_URL,'PROFILES_RPC_URL'),
      httpVersion:'1.1',useBinaryFormat:true,readMaxBytes:16384,writeMaxBytes:16384,
    }));
  }

  async ensureForAccount(accountUuid:UUID,fullName:string | undefined, context: VerifiedContext) {
    const result=await this.client().ensurePersonalProfile({accountUuid,fullName},{
      timeoutMs:3000,headers:{authorization: `Bearer ${await this.signer.delegate('profiles', context)}`},
    });
    return {uuid:parseUuid(result.uuid),account_uuid:parseUuid(result.accountUuid)};
  }
}
