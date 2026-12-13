# How Authorization decides whether an operation can run

The service that owns the operation verifies the incoming signed context and sends a delegated request to `POST /internal/authorization/decisions`. The body supplies the resource, action and target attributes. Authorization takes the actor, caller, origin and original audience from the signed context.

[Open the standalone Mermaid flowchart](authorization-process.mmd)

If a condition expression is indeterminate or a relationship endpoint lacks a valid UUID, that check passes for a deny rule and fails for an allow rule. An unknown resource or action has no candidate rules. [Policy evaluator](../../src/policy.ts) · [Relationship check](../../src/relationship.ts)

For example, to update a profile name, the user rule requires the Gateway to be both caller and origin. Authorization then checks for an `owned_by` edge from the target profile to the actor's account. [Profiles policy](../../src/policies/profiles.policy.yaml)

Only `allowed: true` lets the receiving service proceed. Its RPC guard returns `PermissionDenied` for `allowed: false` and `Unavailable` if the decision request fails, times out or returns an invalid response. [Decision client](../../../../packages/service-runtime/src/decision-client.ts) · [RPC guard](../../../../packages/service-runtime/src/rpc-access.ts)
