// Run inside the release image with an operator-supplied database environment.
import { applySchemaPlans, reportSchemaError } from '/app/packages/persistence/dist/schema/cli.js';
import { loadService } from '/app/packages/persistence/dist/dev/workspace.js';

try {
  const owners = await Promise.all(['authentication', 'profiles', 'accounts', 'graph', 'documents'].map(name => loadService(name)));
  const plans = owners.flatMap(owner => owner.plans);
  await applySchemaPlans(plans, 'ensure', process.env);
  await applySchemaPlans(plans.filter(plan => plan.store === 'postgresql'), 'grant-runtime', process.env);
} catch (error) {
  reportSchemaError(error);
}
