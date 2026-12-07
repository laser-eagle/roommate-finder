import { createContextSigner } from '@roommate/service-runtime/request-context';
import { resourceKinds } from './persistence/mappings.js';

const [kind, id, after] = process.argv.slice(2);
if ((kind || id) && (!resourceKinds.includes(kind) || !id)) throw Error(`Use query [${resourceKinds.join('|')} UUID [cursor]]`);
const target = new URL('http://127.0.0.1:3021');
if (kind) target.pathname = '/internal/graph/resources/' + kind + '/' + encodeURIComponent(id);
if (after) target.searchParams.set('after', after);
const token = await createContextSigner('graph').service('graph');
const response = await fetch(target, { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(5000) });
console.log(JSON.stringify(await response.json(), null, 2));
if (!response.ok) process.exitCode = 1;
