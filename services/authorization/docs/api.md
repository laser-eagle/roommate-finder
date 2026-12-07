# Authorization API reference

<!-- Generated from the service JSDoc and request schema. Run pnpm --filter authorization docs:generate to update. -->

[OpenAPI contract](authorization.openapi.json) · [Decision flowchart](flowcharts/authorization-process.mmd)

## `POST /internal/authorization/decisions`

Decide whether the original caller can perform an operation.

Authorization evaluates the resource, action, and target against the policy of the service that received the original request. The allowed flag tells that service whether to proceed.

Send a bearer JWT that the original recipient signs for Authorization. The delegation includes the signed original request.

| Required field | Meaning |
| --- | --- |
| `resource` | The resource kind bound to the protected operation. |
| `action` | The action that the receiving service requests for this resource. |
| `target` | Scalar attributes that the receiving service supplies for the target. Use an empty object for an operation without target attributes. |

**Example request**

For the cURL example, set AUTHORIZATION_URL to the Authorization service origin and DELEGATION_JWT to the signed delegation for the original request.

```sh
curl --include --request POST \
  "$AUTHORIZATION_URL/internal/authorization/decisions" \
  --header "Authorization: Bearer $DELEGATION_JWT" \
  --header 'Content-Type: application/json' \
  --data '{"resource":"PersonalProfile","action":"updateName","target":{"uuid":"00000000-0000-4000-8000-000000000001"}}'
```

| HTTP status | Meaning |
| --- | --- |
| 200 | Only an explicit allow permits the receiving service to proceed. |
| 400 | The request body does not match the decision schema. |
| 401 | The caller did not supply a valid signed delegation to Authorization. |
| 503 | Authorization could not read a required relationship from Neo4j. |

**Decision responses**

- allow `{"allowed":true}`
- deny `{"allowed":false}`

## Service interfaces

### `DecisionsController`

Accepts internal decision requests from the service that owns the protected operation.

### `DecisionsController.decide`

Verifies the signed delegation before evaluating the operation against the original recipient's policy.

### `decisionSchema`

The receiving service supplies the resource, action and scalar target attributes. The signed delegation supplies the identity.

### `DecisionRequest`

The input to policy evaluation after the request body passes the schema.

### `parseDecision`

Reads the JSON body of a decision request. Extra fields, including identity fields, make the request invalid.

- **Returns** The resource, action and target, or `undefined` for an invalid body.

### `checkAccess`

Evaluates the policy for the service that received the original request.

- `subject` The original request context from the verified delegation.
- `lookup` The graph reader for rules that require a relationship.
- **Returns** An explicit allow or deny decision. Graph read errors propagate to the caller.

### `GraphReader`

Opens a Neo4j driver on the first relationship lookup and closes it on application shutdown.

### `GraphReader.hasRelationship`

Reads the requested edge from the configured Neo4j database for each decision.

- **Throws** A `ServiceUnavailableException` for a connection or query failure.

### `loadPolicyBundle`

Compiles the catalog and its YAML policies at startup.

- `directory` Policy directory. Defaults to `AUTHORIZATION_POLICY_DIR` or the bundled policies.
- **Returns** A selector that takes the original audience and falls back to the catalog default.
- **Throws** An error for unreadable files, invalid policies, unknown policy names or duplicate resources in a selection.

### `Scalar`

A value that a policy expression can read from a target attribute.

### `PolicyPrincipal`

Identity from the verified request that the protected service received.

### `PolicyPrincipal.caller`

The service that signed the original hop to the protected service.

### `PolicyPrincipal.origin`

The first service in the verified chain.

### `PolicyPrincipal.actor`

The user's UUID, or `null` for a service request.

### `PolicyPrincipal.audience`

The service that received the original request and owns the operation.

### `EvaluationScope`

Inputs to a rule condition. The resource supplies `target.kind` and the attributes supply the other target fields.

### `compileCondition`

Compiles a policy expression once. Rules can compare scalar values and combine boolean conditions.

- **Returns** A predicate that returns `undefined` for a missing field, incompatible operands or a result other than a boolean.
- **Throws** An error for invalid syntax, unsupported operations or an expression that exceeds its length or depth limit.

### `ResourcePolicy`

The compiled rules and supported actions for one catalog selection.

### `ResourcePolicy.allows`

Evaluates deny rules first. A matching deny, an unsupported operation or the absence of a matching allow returns `false`.
An indeterminate expression or relationship endpoint satisfies that condition only for a deny rule.

- `attributes` Scalar target attributes from the service that owns the operation.
- `lookup` Reads an edge after the role and expression match a rule that requires a relationship.

### `loadResourcePolicy`

Compiles YAML rules into a policy. A wildcard action expands to the actions in the catalog for that resource.

- `source` YAML policy documents, with one document per resource.
- `catalog` Supported actions by resource.
- **Throws** An error for an invalid document, an unknown action or resource, or a duplicate resource.

### `relationshipSchema`

A directed edge with named node kinds. Each endpoint reads its UUID from `actor.uuid` or a target attribute.

### `HasRelationship`

Reads one directed edge by its source key, relationship type and destination key. Node keys use `Kind/uuid`.

### `matchesRelationship`

Resolves the two endpoint UUIDs and reads the exact directed edge.

- **Returns** `true` for an existing edge, `false` for an absent edge, or `undefined` for an invalid endpoint.
- **Throws** An error if the rule needs a graph reader and none is available, or if the graph read fails.
