# NestJS persistence

Each domain imports its local `DatabaseModule.register()`. PostgreSQL uses a named TypeORM DataSource and standard repositories. MongoDB and graph adapters retain their store-specific validation. Gateway and Web own no databases.

## Configuration and lifecycle

| Store | Runtime variables |
| --- | --- |
| PostgreSQL | `POSTGRES_RUNTIME_URL` |
| MongoDB | `MONGODB_RUNTIME_URL` |
| Neo4j | `NEO4J_RUNTIME_URL`, `NEO4J_RUNTIME_USER`, `NEO4J_RUNTIME_PASSWORD` |
| Neo4j database | Optional `NEO4J_RUNTIME_DATABASE`, default `neo4j` |

Use each owner's runtime database role. Startup checks accessible schemas before listening and never changes schemas. Failed startup and shutdown close connection pools. Schema administration credentials are separate. Neo4j Community needs separate instances for isolation between graph writers.

## Direct TypeORM access

The local database module exports `TypeOrmModule`. Inject the repository for the entity and named owner:

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { primaryKey, sqlPage } from '@roommate/persistence';
import AccountEntity from './persistence/postgresql/entities/account.entity.js';
import type { Account } from './persistence/postgresql/models/account.js';

@Injectable()
export class AccountReader {
  constructor(
    @InjectRepository(AccountEntity, 'accounts')
    private readonly accounts: Repository<Account>,
  ) {}

  find(accountId: number) {
    return this.accounts.findOneBy(primaryKey(this.accounts, { id: accountId }));
  }

  list() {
    return this.accounts.find(sqlPage(this.accounts, { limit: 25 }));
  }
}
```

There is no SQL repository collection, CRUD base class, or transaction factory. Use `findOneBy`, `find`, `insert`, `update`, and `delete` directly. `insert` returns an `InsertResult`; query the row when you need stored defaults. Use `save` only when its insert-or-update behavior is intended.

Keep custom repositories for meaningful operations. Accounts provides email soft deletion and active-address lookup. Profiles provides idempotent personal-profile provisioning. These classes use TypeORM repositories and do not inherit generic CRUD methods.

## Safeguards

- Exact SQL numbers use decimal strings. Column transformers reject JS numbers for `bigint`, `numeric`, and `decimal` writes, including query-builder writes.
- Null and undefined values in native where conditions throw. Use TypeORM `IsNull()` for an intentional null comparison.
- Use `primaryKey(repository, key)` for operations that must address exactly one record. It requires every composite-key field and rejects empty or unknown keys.
- Use `updateValues(repository, changes)` to reject unknown fields, primary-key changes, and changes to the public `uuid` before updating.
- Use `sqlPage(repository, options)` for user-facing lists. It defaults to 50 rows, permits at most 100, limits offsets to 10,000, and adds primary-key ordering.
- For optimistic concurrency, include the expected revision in `update` criteria and check `result.affected === 1`.
- Required fields, local references, email history, and ledger rules remain database constraints. Database grants enforce service ownership.

The helpers validate arguments; they do not execute queries or wrap TypeORM. Direct TypeORM access is trusted application code. It can issue unbounded or multi-row operations, so API handlers must validate input and use these helpers where applicable. Never pass a request body directly as find options or an update payload.

## Transactions

Inject `DataSource` with `@InjectDataSource('accounts')`, then use its transaction manager:

```ts
await source.transaction(async manager => {
  const accounts = manager.getRepository(AccountEntity);
  const result = await accounts.update(
    { ...primaryKey(accounts, { id: accountId }), version },
    { primary_email_id: replacementEmailId, version: version + 1, updated_at: new Date() },
  );
  if (result.affected !== 1) throw new Error('Account changed; reload it.');
  await emailOperations.remove(previousEmailId, manager);
});
```

Use the callback manager for every operation in that transaction. Do not use injected repositories inside the callback. TypeORM releases the transaction query runner afterward; retained transaction repositories reject further queries. No transaction spans services or stores. Perform remote provisioning before opening the local account transaction.

For command-line work, create a Nest application context from the local database module, obtain the named DataSource, and close the context in `finally`. Services have no separate repository bootstrap API.

## Document and graph adapters

MongoDB adapters retain validated equality filters, bounded pagination, BSON precision, and session-scoped transactions. MongoDB transactions need a replica set or sharded cluster and can retry callbacks. Avoid external side effects in those callbacks.

Community and Search retain graph adapters for fixed namespaces, version checks, canonical endpoints, and immutable evaluations. These checks add behavior beyond raw driver calls. Projection records do not authorize access; domain workflows still need current permission checks.
