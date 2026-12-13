import type { DataSource } from 'typeorm';
import Account from '../../../../services/accounts/src/persistence/postgresql/entities/account.entity.js';
import SharedExpense from '../../../../services/households/src/persistence/postgresql/entities/shared_expense.entity.js';
import PersonalProfile from '../../../../services/profiles/src/persistence/postgresql/entities/personal_profile.entity.js';
import ProfileEmployment from '../../../../services/profiles/src/persistence/postgresql/entities/profile_employment.entity.js';
import type { MessagingRepositories } from '../../../../services/messaging/src/persistence/repositories.js';
import type { SearchRepositories } from '../../../../services/search/src/persistence/repositories.js';

export async function typeContract(source:DataSource, messaging:MessagingRepositories, search:SearchRepositories) {
  const accounts=source.getRepository(Account);
  await accounts.findOneBy({id:1});
  // @ts-expect-error Local IDs are numeric.
  await accounts.findOneBy({id:'1'});
  // @ts-expect-error Public UUIDs are not numeric IDs.
  await accounts.findOneBy({uuid:1});
  // @ts-expect-error Full names belong to Profiles.
  await accounts.update({id:1},{full_name:'Name'});
  // @ts-expect-error Monetary amounts use exact decimal strings.
  await source.getRepository(SharedExpense).update({expense_id:'uuid'},{amount_minor:123});
  // @ts-expect-error Education is stored in related records.
  await source.getRepository(PersonalProfile).update({id:1},{education:[]});
  // @ts-expect-error Employment types use a defined vocabulary.
  await source.getRepository(ProfileEmployment).update({id:1},{employment_type:'anything'});
  // @ts-expect-error Mongo identity is immutable through update operations.
  await messaging.mongodb.message.updateById('uuid',{_id:'different'});
  // @ts-expect-error Mongo filters cannot accept raw operators.
  await messaging.mongodb.message.findMany({$where:'return true'});
  // @ts-expect-error Search cannot write Community graph labels.
  await search.neo4j.nodes.CommunityAccount.put({account_id:'uuid',source_version:1});
}
