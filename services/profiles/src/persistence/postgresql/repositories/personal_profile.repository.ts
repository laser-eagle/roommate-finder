import { Injectable } from '@nestjs/common';
import type { UUID } from 'node:crypto';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import Entity from '../entities/personal_profile.entity.js';
import type { PersonalProfile } from '../models/personal_profile.js';

@Injectable()
export class PersonalProfileRepository {
  constructor(
    @InjectRepository(Entity, 'profiles') private readonly profileRows:Repository<PersonalProfile>,
  ) {}

  /** Idempotent internal provisioning; retries preserve existing profile details. */
  async ensureForAccount(accountUuid:UUID, fullName?:string):Promise<PersonalProfile> {
    await this.profileRows.query(`INSERT INTO profiles.personal_profile
      (account_uuid, full_name, interests, schema_version, version)
      VALUES ($1,$2,'[]',1,1) ON CONFLICT (account_uuid) DO NOTHING`,[accountUuid,fullName ?? null]);
    return this.profileRows.createQueryBuilder('profile').where('profile.account_uuid = :uuid',{uuid:accountUuid}).getOneOrFail();
  }

  async uuidForAccount(accountUuid: UUID): Promise<UUID | undefined> {
    const row = await this.profileRows.findOne({ select: { uuid: true }, where: { account_uuid: accountUuid } });
    return row?.uuid;
  }

  async fullName(uuid: UUID, accountUuid: UUID): Promise<string | undefined> {
    const profile = await this.profileRows.createQueryBuilder('profile').select('profile.full_name')
      .where({ uuid, account_uuid: accountUuid }).getOne();
    return profile?.full_name ?? undefined;
  }

  async updateFullName(uuid: UUID, accountUuid: UUID, fullName: string): Promise<boolean> {
    const result = await this.profileRows.createQueryBuilder().update()
      .set({ full_name: fullName, updated_at: new Date(), version: () => 'version + 1' })
      .where('uuid = :uuid AND account_uuid = :accountUuid', { uuid, accountUuid }).execute();
    return result.affected === 1;
  }
}
