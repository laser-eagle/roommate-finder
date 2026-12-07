import {
  createParamDecorator, mixin, UnauthorizedException, type CanActivate, type ExecutionContext, type Type,
} from '@nestjs/common';
import type { UUID } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { createAuthorizedContextVerifier } from './decision-client.js';
import type { VerifiedContext, ServiceAudience } from './request-context.js';

interface ContextRequest {
  headers: IncomingHttpHeaders;
  identity?: VerifiedContext;
}

export function createRequestContextGuard(audience: ServiceAudience): Type<CanActivate> {
  if (!/^roommate:[a-z][a-z0-9_-]*$/.test(audience)) throw new Error('An explicit service audience is required.');
  class RequestContextGuard implements CanActivate {
    private readonly verify = createAuthorizedContextVerifier(audience.slice('roommate:'.length));

    async canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest<ContextRequest>();
      try {
        request.identity = await this.verify(request.headers.authorization);
      } catch {
        throw new UnauthorizedException('Valid signed request context required.');
      }
      return true;
    }
  }
  return mixin(RequestContextGuard);
}

export function getRequestIdentity(context: ExecutionContext): VerifiedContext {
  const { identity } = context.switchToHttp().getRequest<ContextRequest>();
  if (!identity) throw new UnauthorizedException('Verified request context required.');
  return identity;
}

export function getAuthenticatedActor(context: ExecutionContext): UUID {
  const { actor } = getRequestIdentity(context);
  if (!actor) throw new UnauthorizedException('Authenticated user required.');
  return actor;
}

export const AuthenticatedActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => getAuthenticatedActor(context),
);
export const RequestIdentity = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => getRequestIdentity(context),
);
