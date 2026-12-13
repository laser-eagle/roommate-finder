import { Ability, subject, type RawRuleOf } from '@casl/ability';
import { parseAllDocuments } from 'yaml';
import { z } from 'zod';
import { compileCondition, type EvaluationScope, type PolicyPrincipal, type Scalar } from './policy-expression.js';
import { verifiedTraceId } from '@roommate/service-runtime/request-context';
import { logTrace } from '@roommate/service-runtime/request-trace';

import { matchesRelationship, relationshipSchema, type HasRelationship } from './relationship.js';

const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const role = z.enum(['user', 'service', '*']);
const rule = z.strictObject({
  name: z.string().min(1).optional(),
  actions: z.array(z.union([identifier, z.literal('*')])).nonempty(),
  roles: z.array(role).nonempty(),
  effect: z.enum(['EFFECT_ALLOW', 'EFFECT_DENY']),
  condition: z.strictObject({
    match: z.strictObject({ expr: z.string() }).optional(),
    relationship: relationshipSchema.optional(),
  }).refine(value => value.match || value.relationship, 'Empty policy condition.').optional(),
});
const schema = z.strictObject({
  apiVersion: z.literal('roommate/v1'),
  resource: identifier,
  version: z.literal('default'),
  rules: z.array(rule),
});

/** The compiled rules and supported actions for one catalog selection. */
export interface ResourcePolicy {
  /**
   * Evaluates deny rules first. A matching deny, an unsupported operation or the absence of a matching allow returns `false`.
   * An indeterminate expression or relationship endpoint satisfies that condition only for a deny rule.
   * @param attributes - Scalar target attributes from the service that owns the operation.
   * @param lookup - Reads an edge after the role and expression match a rule that requires a relationship.
   */
  allows(principal: PolicyPrincipal, resource: string, action: string, attributes?: Readonly<Record<string, Scalar>>, lookup?: HasRelationship): Promise<boolean>;
}

type Catalog = Readonly<Record<string, readonly string[]>>;
type Predicate = (scope: EvaluationScope) => boolean;
type PolicyAbility = Ability<[string, string | (EvaluationScope & Record<string, unknown>)], Predicate>;

/**
 * Compiles YAML rules into a policy. A wildcard action expands to the actions in the catalog for that resource.
 * @param source - YAML policy documents, with one document per resource.
 * @param catalog - Supported actions by resource.
 * @throws An error for an invalid document, an unknown action or resource, or a duplicate resource.
 */
export function loadResourcePolicy(source: string, catalog: Catalog): ResourcePolicy {
  const allows: RawRuleOf<PolicyAbility>[] = [];
  const denies: RawRuleOf<PolicyAbility>[] = [];
  const relationships = new Map<Predicate, z.infer<typeof relationshipSchema>>();
  const seen = new Set<string>();
  const docs = parseAllDocuments(source, { schema: 'core' });
  if (!docs.length) throw new Error('A resource policy document is required.');
  for (const doc of docs) {
    if (doc.errors.length || doc.warnings.length) throw doc.errors[0] ?? doc.warnings[0];
    const { resource, rules } = schema.parse(doc.toJS({ maxAliasCount: 0 }));
    if (!Object.hasOwn(catalog, resource) || seen.has(resource)) throw new Error('Unknown or duplicate policy resource: ' + resource);
    seen.add(resource);
    for (const [index, rule] of rules.entries()) {
      const supported = catalog[resource];
      if (rule.actions.some(action => action !== '*' && !supported.includes(action))) throw new Error('Unknown policy action for ' + resource);
      const actions = rule.actions.includes('*') ? [...supported] : rule.actions;
      const inverted = rule.effect === 'EFFECT_DENY';
      const matches = rule.condition?.match && compileCondition(rule.condition.match.expr);
      const conditions: Predicate = scope => {
        const role = scope.principal.actor === null ? 'service' : 'user';
        if (!rule.roles.includes('*') && !rule.roles.includes(role)) return false;
        if (!matches) return true;
        // Missing data or a non-boolean result can never grant access or bypass a denial.
        return matches(scope) ?? inverted;
      };
      if (rule.condition?.relationship) relationships.set(conditions, rule.condition.relationship);
      (inverted ? denies : allows).push({ subject: resource, action: actions, inverted, conditions, reason: rule.name ?? `rule ${index + 1}` });
    }
  }
  // CASL gives later rules precedence. Denials always outrank matching allowances.
  const ability: PolicyAbility = new Ability([...allows, ...denies], {
    conditionsMatcher: predicate => candidate => predicate(candidate as unknown as EvaluationScope),
    // 'manage' and 'all' are ordinary catalog identifiers in these policy files.
    anyAction: '\0', anySubjectType: '\0',
  });
  return {
    async allows(principal, resource, action, attributes = {}, lookup) {
      const validInput = Object.hasOwn(catalog, resource) && catalog[resource].includes(action) &&
        (principal.actor === null || (typeof principal.actor === 'string' && principal.actor.length > 0));
      const candidate = subject(resource, { principal, resource, attributes });
      let matched;
      for (const rule of validInput ? ability.rulesFor(action, resource) : []) {
        if (!rule.matchesConditions(candidate)) continue;
        const edge = rule.conditions && relationships.get(rule.conditions);
        if (edge && !(await matchesRelationship(edge, candidate, lookup) ?? rule.inverted)) continue;
        matched = rule;
        break;
      }
      const allowed = !!matched && !matched.inverted;
      const traceId = verifiedTraceId(principal);
      if (traceId) {
        logTrace(traceId, 'authorization', 'policy.evaluated', {
          audience: principal.audience,
          caller: principal.caller, origin: principal.origin, role: principal.actor === null ? 'service' : 'user',
          resource, action, outcome: allowed ? 'allow' : 'deny', rule: matched?.reason ?? null,
        });
      }
      return allowed;
    },
  };
}
