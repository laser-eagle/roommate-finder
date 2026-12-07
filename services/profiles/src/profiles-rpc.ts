import type {INestApplication} from '@nestjs/common';
import {Code,ConnectError} from '@connectrpc/connect';
import {connectNodeAdapter} from '@connectrpc/connect-node';
import {ProfilesService} from '@roommate-contracts/profiles';
import {parseUuid} from '@roommate/service-runtime/node';
import { profileAccessInterceptor } from './personal-profile/profile-policy.js';
import { profileNameMethods } from './personal-profile/profile-name.js';
import {PersonalProfileRepository} from './persistence/postgresql/repositories/personal_profile.repository.js';

export function configureProfilesRpc(app:INestApplication, env:NodeJS.ProcessEnv=process.env):void {
  const profiles=app.get(PersonalProfileRepository);
  const handler=connectNodeAdapter({
    interceptors: [profileAccessInterceptor(env, account => profiles.uuidForAccount(account))],
    grpc:false,grpcWeb:false,connect:true,readMaxBytes:16384,writeMaxBytes:16384,
    routes:router=>router.service(ProfilesService,{
      async ensurePersonalProfile(request,context) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(request.accountUuid)) throw new ConnectError('Invalid account UUID.',Code.InvalidArgument);
        const name=request.fullName?.trim();
        if (request.fullName!==undefined && (!name || name.length>200)) throw new ConnectError('Invalid full name.',Code.InvalidArgument);
        if (context.signal.aborted) throw new ConnectError('Request cancelled.',Code.Canceled);
        try {
          const profile=await profiles.ensureForAccount(parseUuid(request.accountUuid),name);
          return {uuid:profile.uuid,accountUuid:profile.account_uuid};
        } catch {throw new ConnectError('Profile provisioning failed.',Code.Unavailable);}
      },
      ...profileNameMethods(profiles),
    }),
  });
  // Mount before Nest's JSON parser; protobuf payloads remain raw request streams.
  app.use((request:any,response:any,next:()=>void)=>{
    if (request.url?.startsWith('/roommate.v1.ProfilesService/')) handler(request,response);
    else next();
  });
}
