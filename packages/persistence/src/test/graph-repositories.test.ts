import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { loadService } from '../dev/workspace.js';
import { graphRepositories, verifyGraph } from '../runtime/neo4j.js';
import { canonical } from '../runtime/graph-values.js';
import { graphDouble } from './runtime-fixtures.js';

const contractFor = async owner => (await loadService(owner)).plans.find(plan => plan.store === 'neo4j').contract;
const record = value => ({ get:name => value[name] });

test('Community repositories restrict graph namespaces, versions, and canonical endpoints', async () => {
  const contract = await contractFor('community');
  const mock = graphDouble(contract, async (query, parameters) => ({ records:parameters.properties ? [record({ value:parameters.properties, applied:true })] : [] }));
  await verifyGraph(mock.driver, 'owned_graph', contract, 'community');
  const graph = graphRepositories(mock.driver, 'owned_graph', contract, () => {});
  assert.deepEqual(Object.keys(graph.nodes), contract.nodes.map(node => node.label));
  assert.equal(graph.nodes.SearchMatchProfile, undefined);
  const [from, to] = [randomUUID(), randomUUID()].sort();
  assert.deepEqual(await graph.nodes.CommunityAccount.put({ account_id:from, source_version:2 }), { value:{ account_id:from, source_version:2 }, applied:true });
  await graph.relationships.COMMUNITY_CONNECTED_TO.put(from, to, { source_key:'connection-1', source_version:2, projected_at:new Date('2030-01-01') });
  const writes = mock.calls.filter(call => call.parameters.properties);
  assert.ok(writes.every(call => !call.query.includes('Search') && !call.query.includes('DETACH DELETE')));
  assert.match(writes[0].query, /coalesce\(n.source_version, 0\) < \$properties.source_version/);
  assert.match(writes[1].query, /coalesce\(r.source_version, 0\) < \$properties.source_version/);
  assert.ok(mock.sessions.every(session => session.closed && session.options.database === 'owned_graph'));
  await assert.rejects(graph.nodes.CommunityAccount.put({ account_id:from, source_version:0 }), /positive safe integer/);
  await assert.rejects(graph.nodes.CommunityAccount.put({ account_id:from, source_version:1, labels:['SearchMatchProfile'] }), /Invalid repository field/);
  await assert.rejects(graph.relationships.COMMUNITY_CONNECTED_TO.put(to, from, { source_key:'bad', source_version:1, projected_at:new Date() }), /canonical ordered/);
  await assert.rejects(verifyGraph(mock.driver, 'owned_graph', contract, 'search'), /ownership mismatch/);
  let scoped;
  await graph.transaction(async tx => { scoped = tx; await tx.nodes.CommunityAccount.findById(from); });
  await assert.rejects(scoped.nodes.CommunityAccount.findById(from), /transaction has ended/);
});

test('Search graph repositories validate immutable evaluations and exclude expired results', async () => {
  const contract = await contractFor('search');
  const mock = graphDouble(contract, async (query, parameters) => ({ records:parameters.properties ? [record({ value:parameters.properties, applied:true })] : [] }));
  const graph = graphRepositories(mock.driver, 'neo4j', contract, () => {});
  const from = randomUUID(), to = randomUUID();
  const versions = { candidate:{ profile:2 }, seeker:{ profile:1 } };
  const evaluation = {
    evaluation_id:randomUUID(), evaluation_key:createHash('sha256').update(canonical([from, to, 'v1', versions])).digest('hex'),
    seeker_profile_id_ref:from, candidate_profile_id_ref:to, evaluation_version:'v1', source_versions_json:canonical(versions),
    required_criteria_met:true, score:0.8, explanation_json:'{"shared":"quiet"}', computed_at:new Date('2030-01-01'), expires_at:new Date('2030-01-02'),
  };
  const repository = graph.relationships.SEARCH_COMPATIBLE_WITH;
  const stored = await repository.put(from, to, evaluation);
  assert.deepEqual(stored.value, evaluation);
  await repository.findById(evaluation.evaluation_id);
  await repository.findFrom(from, { limit:5 });
  assert.ok(mock.calls.filter(call => !call.parameters.properties).every(call => call.query.includes('r.expires_at > datetime()')));
  await assert.rejects(repository.put(from, to, { ...evaluation, evaluation_key:'wrong' }), /does not match/);
  await assert.rejects(repository.put(from, from, evaluation), /endpoints do not match/);
  await assert.rejects(repository.put(from, to, { ...evaluation, expires_at:evaluation.computed_at }), /expiration/);
  await assert.rejects(repository.put(from, to, { ...evaluation, source_versions_json:'{"z":1,"a":1}' }), /canonical JSON/);
  await assert.rejects(repository.put(from, to, { ...evaluation, score:Infinity }), /finite number/);
  const failing = graphDouble(contract, async () => { throw new Error('driver failed'); });
  await assert.rejects(graphRepositories(failing.driver, 'neo4j', contract, () => {}).nodes.SearchMatchProfile.findById(from), /driver failed/);
  assert.ok(failing.sessions.every(session => session.closed));
});
