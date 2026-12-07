import { decisionSchema, type DecisionRequest } from './decision-schema.js';
import type { HasRelationship } from './relationship.js';
import { loadPolicyBundle } from './policy-bundle.js';
import type { VerifiedContext } from '@roommate/service-runtime/request-context';

const policyFor = loadPolicyBundle();

/**
 * Reads the JSON body of a decision request. Extra fields, including identity fields, make the request invalid.
 * @returns The resource, action and target, or `undefined` for an invalid body.
 */
export function parseDecision(value: unknown): DecisionRequest | undefined {
  const result = decisionSchema.safeParse(value);
  return result.success ? result.data : undefined;
}

/**
 * Evaluates the policy for the service that received the original request.
 * @param subject - The original request context from the verified delegation.
 * @param lookup - The graph reader for rules that require a relationship.
 * @returns An explicit allow or deny decision. Graph read errors propagate to the caller.
 */
export function checkAccess(subject: VerifiedContext, {resource, action, target}: DecisionRequest, lookup?: HasRelationship): Promise<boolean> {
  return policyFor(subject.audience).allows(subject, resource, action, target, lookup);
}
