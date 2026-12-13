# Authorization policies

For the decision endpoint, request and response examples, and service interfaces, see the [Authorization API reference](../../services/authorization/docs/api.md).

Authorization loads a YAML bundle at startup. The catalog selects the policy files for each service and lists the supported actions. Set `AUTHORIZATION_POLICY_DIR` to supply a different bundle. Each receiving service binds an operation to a resource, action and target. Its shared guard waits for an explicit allow. [Policy catalog](../../services/authorization/src/policies/catalog.policy.yaml)

## Profile ownership

The profile read and edit rule contains this condition.

```yaml
condition:
  match:
    expr: caller.service == "gateway" && origin.service == "gateway"
  relationship:
    from: { kind: Profile, id: target.uuid }
    type: owned_by
    to: { kind: Account, id: actor.uuid }
```

Profiles resolves the account-addressed request to a profile UUID. It uses that UUID for the decision and for the data operation. Authorization gets the actor UUID from the verified delegation. It checks the exact directed edge in Neo4j. Both the expression and the edge must match. The provisioning rule uses the Accounts service identity because the profile does not exist yet. [Profiles policy](../../services/authorization/src/policies/profiles.policy.yaml)

Graph projects relationship changes asynchronously. A new profile becomes accessible when its edge appears. Removing the edge blocks subsequent decisions. A failed graph query blocks the operation and reports service unavailability. Authorization does not cache relationship decisions.

## Policy evaluation

Each rule specifies actions, roles and an effect. Conditions can compare `actor.uuid`, `caller.service`, `origin.service`, `audience.service` and target attributes. Conditions support scalar equality, numeric comparisons and boolean operators. A matching deny takes precedence over an allow. An operation with no matching allow is denied. [Policy evaluator](../../services/authorization/src/policy.ts)

Set `AUTHORIZATION_NEO4J_URL` to the graph that the projector maintains for the same environment. Set `AUTHORIZATION_NEO4J_DATABASE` to select a database. For authenticated Neo4j deployments, supply a read-only login through `AUTHORIZATION_NEO4J_USER` and `AUTHORIZATION_NEO4J_PASSWORD`.
