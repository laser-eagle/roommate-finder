import { Code, ConnectError, type ServiceImpl } from '@connectrpc/connect';
import type { ProfilesService } from '@roommate-contracts/profiles';
import { parseUuid } from '@roommate/service-runtime/node';
import type { PersonalProfileRepository } from '../persistence/postgresql/repositories/personal_profile.repository.js';
import { profileGrants, selectedProfile } from './profile-policy.js';

export function profileNameMethods(repository: PersonalProfileRepository):
  Pick<ServiceImpl<typeof ProfilesService>, 'getPersonalProfileName' | 'updatePersonalProfileName'> {
  return {
    async getPersonalProfileName(request, context) {
      const uuid = context.values.get(selectedProfile);
      if (!uuid) throw new ConnectError('Personal profile not found.', Code.NotFound);
      const accountUuid = parseUuid(request.accountUuid);
      const fullName = await repository.fullName(uuid, accountUuid);
      return { accountUuid, fullName, permissions: context.values.get(profileGrants) };
    },
    async updatePersonalProfileName(request, context) {
      const uuid = context.values.get(selectedProfile);
      if (!uuid) throw new ConnectError('Personal profile not found.', Code.NotFound);
      const accountUuid = parseUuid(request.accountUuid);
      const fullName = request.fullName.trim();
      if (!fullName || fullName.length > 200 || /[\0\uD800-\uDFFF]/u.test(fullName)) {
        throw new ConnectError('Invalid full name.', Code.InvalidArgument);
      }
      if (context.signal.aborted) throw new ConnectError('Request cancelled.', Code.Canceled);
      if (!await repository.updateFullName(uuid, accountUuid, fullName)) {
        throw new ConnectError('Personal profile not found.', Code.NotFound);
      }
      return { accountUuid, fullName };
    },
  };
}
