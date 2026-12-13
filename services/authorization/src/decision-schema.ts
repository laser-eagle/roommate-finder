import type { CheckAccessRequest } from '@roommate-contracts/authorization';
import { z } from 'zod';

const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,95}$/);

/** The receiving service supplies the resource, action and scalar target attributes. The signed delegation supplies the identity. */
export const decisionSchema = z.strictObject({
  resource: identifier.describe('The resource kind bound to the protected operation.'),
  action: identifier.describe('The action that the receiving service requests for this resource.'),
  target: z.record(identifier, z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .describe('Scalar attributes that the receiving service supplies for the target. Use an empty object for an operation without target attributes.'),
}) satisfies z.ZodType<Pick<CheckAccessRequest, 'resource' | 'action' | 'target'>>;

/** The input to policy evaluation after the request body passes the schema. */
export type DecisionRequest = z.infer<typeof decisionSchema>;
