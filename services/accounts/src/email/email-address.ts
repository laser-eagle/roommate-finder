import { BadRequestException } from '@nestjs/common';

export function normalizeEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const [local, domain, extra] = email.split('@');
  if (email.length > 254 || !local || local.length > 64 || !domain || extra !== undefined) {
    throw new BadRequestException('Enter a valid email address.');
  }
  const labels = domain.split('.');
  if (!local.split('.').every((part) => /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+$/.test(part)) ||
      labels.length < 2 || !labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    throw new BadRequestException('Enter a valid email address.');
  }
  return email;
}
