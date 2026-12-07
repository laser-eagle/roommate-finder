import jsep from 'jsep';

/** A value that a policy expression can read from a target attribute. */
export type Scalar = string | number | boolean | null;
/** Identity from the verified request that the protected service received. */
export interface PolicyPrincipal {
  /** The service that signed the original hop to the protected service. */
  readonly caller: string;
  /** The first service in the verified chain. */
  readonly origin: string;
  /** The user's UUID, or `null` for a service request. */
  readonly actor: string | null;
  /** The service that received the original request and owns the operation. */
  readonly audience: string;
}
/** Inputs to a rule condition. The resource supplies `target.kind` and the attributes supply the other target fields. */
export interface EvaluationScope {
  principal: PolicyPrincipal;
  resource: string;
  attributes: Readonly<Record<string, Scalar>>;
}

const unknown = Symbol('invalid or missing operand');
type Value = Scalar | typeof unknown;
type Evaluate = (scope: EvaluationScope) => Value;

function propertyPath(node: jsep.Expression, depth = 0): string[] {
  if (depth > 4) throw new Error('Unknown policy property path.');
  if (node.type === 'Identifier') return [(node as jsep.Identifier).name];
  const member = node as jsep.MemberExpression;
  if (member.type !== 'MemberExpression' || member.computed || member.optional || member.property.type !== 'Identifier') {
    throw new Error('Conditions require a named policy field.');
  }
  return [...propertyPath(member.object, depth + 1), (member.property as jsep.Identifier).name];
}

function field(node: jsep.Expression): Evaluate {
  const parts = propertyPath(node);
  switch (parts.join('.')) {
    case 'actor.uuid': return ({ principal }) => principal.actor;
    case 'caller.service': return ({ principal }) => principal.caller;
    case 'origin.service': return ({ principal }) => principal.origin;
    case 'audience.service': return ({ principal }) => principal.audience;
    case 'target.kind': return ({ resource }) => resource;
  }
  const [root, key] = parts;
  if (parts.length !== 2 || root !== 'target' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(key) ||
      key === 'constructor' || key === 'prototype') throw new Error('Unknown policy field: ' + parts.join('.'));
  return ({ attributes }) => Object.hasOwn(attributes, key) ? attributes[key] : unknown;
}

function compile(node: jsep.Expression, depth = 0): Evaluate {
  if (depth > 20) throw new Error('Policy expression is nested too deeply.');
  switch (node.type) {
    case 'Literal': {
      const { value } = node as jsep.Literal;
      if (value === null || typeof value === 'string' || typeof value === 'boolean' ||
          (typeof value === 'number' && Number.isFinite(value))) return () => value;
      break;
    }
    case 'MemberExpression': return field(node);
    case 'UnaryExpression': {
      const { operator, argument } = node as jsep.UnaryExpression;
      if (operator !== '!') break;
      const operand = compile(argument, depth + 1);
      return scope => {
        const v = operand(scope);
        return typeof v === 'boolean' ? !v : unknown;
      };
    }
    case 'BinaryExpression': {
      const { operator, left, right } = node as jsep.BinaryExpression;
      if (!['==', '!=', '&&', '||', '<', '<=', '>', '>='].includes(operator)) break;
      const lhs = compile(left, depth + 1);
      const rhs = compile(right, depth + 1);
      return scope => {
        const a = lhs(scope), b = rhs(scope);
        if (a === unknown || b === unknown) return unknown;
        if (operator === '==' || operator === '!=') {
          if (a !== null && b !== null && typeof a !== typeof b) return unknown;
          return operator === '==' ? a === b : a !== b;
        }
        if (operator === '&&' || operator === '||') {
          if (typeof a !== 'boolean' || typeof b !== 'boolean') return unknown;
          return operator === '&&' ? a && b : a || b;
        }
        if (typeof a !== 'number' || typeof b !== 'number' || !Number.isFinite(a) || !Number.isFinite(b)) return unknown;
        switch (operator) {
          case '<': return a < b;
          case '<=': return a <= b;
          case '>': return a > b;
          case '>=': return a >= b;
          default: return unknown;
        }
      };
    }
  }
  throw new Error('Unsupported policy expression node or operator: ' + node.type);
}

/**
 * Compiles a policy expression once. Rules can compare scalar values and combine boolean conditions.
 * @returns A predicate that returns `undefined` for a missing field, incompatible operands or a result other than a boolean.
 * @throws An error for invalid syntax, unsupported operations or an expression that exceeds its length or depth limit.
 */
export function compileCondition(source: string): (scope: EvaluationScope) => boolean | undefined {
  if (!source.trim() || source.length > 1024) throw new Error('Policy expressions must have 1–1024 characters.');
  const tree = jsep(source);
  if (tree.type === 'Literal' && typeof (tree as jsep.Literal).value !== 'boolean') {
    throw new Error('A policy condition must produce a boolean.');
  }
  const evaluate = compile(tree);
  return scope => {
    const result = evaluate(scope);
    return typeof result === 'boolean' ? result : undefined;
  };
}
