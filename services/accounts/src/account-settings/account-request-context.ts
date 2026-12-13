import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { getAuthenticatedActor, getRequestIdentity } from '@roommate/service-runtime/nest-actor';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import type { AccountContext } from './account-policy.js';

export const AccountEmailAccess = (action: string) => RequireAccess('AccountEmails', action,
  (_request, identity) => ({ account_uuid: identity.actor ?? '' }));

export const AccountRequest = createParamDecorator((_data: unknown, context: ExecutionContext): AccountContext => ({
  actor: getRequestIdentity(context),
  target: getAuthenticatedActor(context),
}));
