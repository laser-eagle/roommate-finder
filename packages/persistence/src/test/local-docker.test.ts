import assert from 'node:assert/strict';
import test from 'node:test';
import { localAddress, postgresAdminUrl, type LocalDatabase } from '../dev/local-docker.js';

function database(target: number, published: string, host_ip = '127.0.0.1'): LocalDatabase {
  return { ports: [{ target, published, host_ip }], environment: {
    POSTGRES_USER: 'test@user', POSTGRES_PASSWORD: 'test:/password', POSTGRES_DB: 'test db',
  } };
}

test('database aliases preserve published ports and URL encoding', () => {
  assert.equal(localAddress(database(5432, '55431'), 5432), 'postgres.db.local:55431');
  assert.equal(localAddress(database(5432, '15432'), 5432), 'postgres.db.local:15432');
  assert.equal(localAddress(database(27017, '27017'), 27017), 'mongo.db.local:27017');
  assert.equal(localAddress(database(27017, '37017'), 27017), 'mongo.db.local:37017');
  assert.equal(localAddress(database(7687, '7687'), 7687), 'neo4j.db.local:7687');
  assert.equal(localAddress(database(7687, '17687'), 7687), 'neo4j.db.local:17687');
  const url = new URL(postgresAdminUrl(database(5432, '55431')));
  assert.equal(url.hostname, 'postgres.db.local');
  assert.equal(decodeURIComponent(url.username), 'test@user');
  assert.equal(decodeURIComponent(url.password), 'test:/password');
  assert.equal(decodeURIComponent(url.pathname), '/test db');
});

test('database aliases still require a real loopback port binding', () => {
  assert.throws(() => localAddress(database(5432, '5432', '0.0.0.0'), 5432), /loopback/);
  assert.throws(() => localAddress(database(5432, '5432'), 27017), /loopback/);
});
