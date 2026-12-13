import type { UUID } from 'node:crypto';
import { Code, ConnectError, createContextKey, type Interceptor } from '@connectrpc/connect';
import { ProfilesService } from '@roommate-contracts/profiles';
import { parseUuid } from '@roommate/service-runtime/node';
import { rpcAccess } from '@roommate/service-runtime/rpc-access';
import { profileOperations } from './generated/profile-operations.js';

export const selectedProfile = createContextKey<UUID | undefined>(undefined);
const bindings = {
  ensurePersonalProfile: ['PersonalProfile', 'provision'],
  getPersonalProfileName: ['PersonalProfile', 'readName'],
  updatePersonalProfileName: ['PersonalProfile', 'updateName'],
} as const satisfies Record<keyof typeof ProfilesService.method, readonly [string, string]>;

export const profileGrants = createContextKey<string[]>([]);

export function profileAccessInterceptor(env: NodeJS.ProcessEnv, findProfile: (account: UUID) => Promise<UUID | undefined>): Interceptor {
  return rpcAccess('profiles', env, {
    serviceName: ProfilesService.typeName, bindings,
    async target({ message, method, contextValues }): Promise<Record<string, string>> {
      let accountUuid;
      try {
        const id = 'accountUuid' in message && typeof message.accountUuid === 'string' ? message.accountUuid : '';
        accountUuid = parseUuid(id);
      } catch { throw new ConnectError('Invalid account UUID.', Code.InvalidArgument); }
      if (method.localName === 'ensurePersonalProfile') return { account_uuid: accountUuid };
      const uuid = await findProfile(accountUuid);
      contextValues.set(selectedProfile, uuid);
      return uuid ? { uuid } : {};
    },
    async onAllowed(request, allows) {
      if (request.method.localName === 'getPersonalProfileName' && await allows(bindings.updatePersonalProfileName[1])) {
        request.contextValues.set(profileGrants, [profileOperations.setFullName.permission]);
      }
    },
  });
}
