import { ForbiddenException } from '@nestjs/common';
import { OperationPolicy, type OperationContext } from '@roommate/service-runtime/authorization';
import type { VerifiedContext } from '@roommate/service-runtime/request-context';
import type { UUID } from 'node:crypto';
import { requestDecision } from '@roommate/service-runtime/decision-client';
import { accountOperations } from './generated/account-operations.js';

export type AccountContext = OperationContext<VerifiedContext, UUID>;

export const accountPolicy = new OperationPolicy<keyof typeof accountOperations, VerifiedContext, UUID>(
  accountOperations,
  ({ actor, target }) => permission => requestDecision(actor, 'AccountEmails', permission, { account_uuid: target }),
  () => new ForbiddenException('Account permission denied.'),
);
