import { ForbiddenException, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { getRequestIdentity } from './nest-actor.js';
import type { VerifiedContext } from './request-context.js';
import { requestDecision } from './decision-client.js';

type Attributes = NonNullable<Parameters<typeof requestDecision>[3]>;
interface AccessRequest {
  params?: Record<string, string>;
  body?: Record<string, unknown>;
}
type Project = (request: AccessRequest, identity: VerifiedContext) => Attributes;
interface AccessBinding { resource: string; action: string; project?: Project }

const binding = Symbol('resource/action');

export function RequireAccess(resource: string, action: string, project?: Project): MethodDecorator {
  return SetMetadata(binding, { resource, action, project } satisfies AccessBinding);
}

export class ResourceAccessGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const identity = getRequestIdentity(context);
    const access: AccessBinding | undefined = Reflect.getOwnMetadata(binding, context.getHandler());
    if (access) {
      const request = context.switchToHttp().getRequest<AccessRequest>();
      if (await requestDecision(identity, access.resource, access.action, access.project?.(request, identity))) return true;
    }
    throw new ForbiddenException('Access denied.');
  }
}
