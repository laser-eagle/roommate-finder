# Graph service

Graph maintains a read-only HTTP view of resource relationships in Neo4j. Accounts and Profiles own the source records. Each personal profile points to its account through `profiles.personal_profile.account_uuid`.

## Run locally

From the repository root, run `pnpm build`, then `pnpm dev`. Graph listens on `127.0.0.1:3021`. Full development startup prepares the capture triggers, local database credentials, and trusted signing keys. The registration-only stack runs separately.

For a separate deployment, initialize the Accounts and Profiles schemas first. Run `pnpm --filter graph db:init` with schema credentials. The PostgreSQL installer needs permission to install triggers on the mapped tables. Grant the worker login the `roommate_graph_runtime` role. Configure the runtime as shown in [.env.example](.env.example), then run `pnpm --filter graph start:prod`.

## View the graph

Open the [live graph map](https://admin.roommatefinder.local/admin/graph). The map queries local Neo4j on open and refreshes every five seconds. Each node shows its entity type and a short UUID. Hover over the node to see the full UUID. The arrows show `owns` from Account to Profile and `owned_by` from Profile to Account.

Open the settings gear to set separate limits for Accounts and Profiles from 0 to 100. Both default to 10. The map selects Accounts in key order and gives their Profiles priority within the Profile limit. Any remaining slots show other Profiles. The URL and browser remember the selected limits.

For an ad hoc Cypher query, open [Neo4j Browser](https://neo4j-browser.db.local/).

## Query a resource

For a local status query, run `pnpm --filter graph query`. To inspect a profile, run `pnpm --filter graph query Profile <profile-uuid>`.

A trusted backend signs a service request for audience `graph`. The endpoint accepts a direct service identity. It returns the resource and one page of its incoming and outgoing relationships.

```ts
const token = await createContextSigner('profiles').service('graph');
const response = await fetch(
  `http://127.0.0.1:3021/internal/graph/resources/Profile/${profileUuid}?limit=50`,
  { headers: { authorization: 'Bearer ' + token } },
);
```

Use `Account` or `Profile` with the domain UUID. A query for either endpoint returns both directed relationships. Each relationship contains its `type`, `from`, and `to`. Endpoint keys use the form `Account/<uuid>` or `Profile/<uuid>`.

The default page size is 50. The maximum is 100. When a response includes `nextCursor`, pass it as the URL-encoded `after` parameter for the next page. An unknown UUID returns HTTP 404. A newly committed resource can return 404 until projection completes. The `@roommate-contracts/graph` package exports the response schema.

A signed `GET /` returns the pending count, oldest pending timestamp, and count waiting for an endpoint. Authorization checks that require immediate revocation must consult the authoritative owner.

## Capture and recovery

PostgreSQL triggers queue committed inserts, mapped updates, deletes, and truncations. Each service instance runs two projection workers by default. Set `GRAPH_WORKERS` from 1 through 8. All instances share the PostgreSQL work queue.

Each source owner keeps its declarations in `src/persistence/graph-mapping.json`. Graph packages these declarations at build time. Both edges use the profile UUID as their source identity. Reassignment replaces both directions in a single Neo4j transaction. A profile can arrive before its account during registration. The worker keeps the profile node and retries its ownership links when the account arrives.

After restoring Neo4j from an older backup, run `pnpm --filter graph reconcile`. This command queues existing source records, projected nodes, and relationship owners. Workers remove stale graph entries and restore missing ones. See [Graph implementation](./_imp/Graph.imp.md).

## Verification

Run `pnpm --filter graph test` for mapping tests after building. Run `pnpm --filter graph test:integration` with Docker for an isolated HTTP and database test. The integration test creates and removes its own Compose project.
