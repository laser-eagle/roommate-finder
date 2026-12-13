import { ForbiddenException } from '@nestjs/common';
import { internalUrl } from '@roommate/service-runtime/node';
import type { Request } from 'express';
import { browserSessionCookie, browserTokenPattern } from './browser-sessions.js';

export function readCookie(request: Request): string | undefined {
  const prefix = `${browserSessionCookie}=`;
  const token = request.headers.cookie?.split(';').map((entry) => entry.trim())
    .find((entry) => entry.startsWith(prefix))?.slice(prefix.length);
  return token && browserTokenPattern.test(token) ? token : undefined;
}

export function requireWebOrigin(request: Request) {
  const origin = internalUrl(process.env.REGISTRATION_PUBLIC_ORIGIN, 'REGISTRATION_PUBLIC_ORIGIN');
  if (request.headers.origin !== origin) throw new ForbiddenException('Use the configured web origin.');
  return origin;
}
