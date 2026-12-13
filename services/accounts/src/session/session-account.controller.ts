import { RequireAccess } from '@roommate/service-runtime/nest-access';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { parseUuid } from '@roommate/service-runtime/node';
import type { UUID } from 'node:crypto';
import type { DataSource } from 'typeorm';

@Controller('internal/session-account')
export class SessionAccountController {
  constructor(@InjectDataSource('accounts') private readonly source: DataSource) {}

  @Post()
  @RequireAccess('SessionAccount', 'lookup', request => {
    const accountUuid = request.body?.accountUuid;
    return typeof accountUuid === 'string'
      ? { selector: 'uuid', account_uuid: accountUuid.toLowerCase() }
      : { selector: 'email', account_uuid: '' };
  })
  @HttpCode(200)
  async find(@Body() body: unknown) {
    const input = body as { accountUuid?: unknown; email?: unknown } | null;
    const byUuid = typeof input?.accountUuid === 'string';
    let value: string;
    if (typeof input?.accountUuid === 'string') {
      try { value = parseUuid(input.accountUuid); } catch { return { account: null }; }
    } else if (typeof input?.email === 'string' && input.email.length <= 254) {
      value = input.email.trim().toLowerCase();
    } else {
      return { account: null };
    }

    const [account] = await this.source.query(`SELECT a.uuid AS "accountUuid",e.normalized_email AS email,e.verified_at IS NOT NULL AS "emailVerified"
      FROM accounts.account a JOIN accounts.account_email e ON e.id=a.primary_email_id AND e.account_id=a.id
      WHERE a.status IN ('pending','active') AND e.deleted_at IS NULL
        AND ${byUuid ? 'a.uuid' : 'e.normalized_email'}=$1`, [value]) as { accountUuid: UUID; email: string; emailVerified: boolean }[];
    if (!account) return { account: null };

    return { account };
  }
}
