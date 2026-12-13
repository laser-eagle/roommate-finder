import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type EntityManager, type Repository } from 'typeorm';
import { primaryKey, sqlPage, type Page } from '@roommate/persistence';
import Entity from '../entities/account_email.entity.js';
import type { AccountEmail } from '../models/account_email.js';

/** Email history operations. Ordinary reads and inserts use TypeORM directly. */
@Injectable()
export class AccountEmailRepository {
  constructor(@InjectRepository(Entity,'accounts') private readonly rows:Repository<AccountEmail>) {}

  async remove(emailId:number, manager:EntityManager = this.rows.manager):Promise<boolean> {
    const rows=manager.getRepository(Entity);
    const result=await rows.update({...primaryKey(rows,{id:emailId}),deleted_at:IsNull()}, {deleted_at:new Date()});
    return result.affected===1;
  }

  findActive(accountId:number, options:Page<AccountEmail> = {}):Promise<AccountEmail[]> {
    return this.rows.find({...sqlPage(this.rows,options),where:{account_id:accountId,deleted_at:IsNull()}});
  }
}
