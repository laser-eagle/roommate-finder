import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import config from '../../ecosystem.registration.config.cjs';

const gateway = `http://127.0.0.1:${config.ports.gateway}`;
const key = randomUUID();
const body = JSON.stringify({
  email: `registration-${key}@example.test`,
  fullName: 'Registration Smoke Test',
  roles: ['renter'],
  password: `Test ${randomUUID()}`,
});

async function register() {
  const response = await fetch(`${gateway}/registration`, {
    method: 'POST',
    signal: AbortSignal.timeout(12000),
    headers: { 'content-type': 'application/json', 'idempotency-key': key },
    body,
  });
  assert.equal(response.status, 202, `Expected HTTP 202, received HTTP ${response.status}`);
  const result = await response.json();
  assert.deepEqual(Object.keys(result).sort(), ['accountUuid', 'personalProfileUuid', 'status', 'uuid']);
  assert.equal(result.status, 'pending_activation');
  for (const field of ['accountUuid', 'personalProfileUuid', 'uuid']) {
    assert.match(result[field], /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  }
  return result;
}

// PM2 starts the HTTP processes asynchronously. Give Gateway time to bind.
for (let attempt = 0; attempt < 40; attempt++) {
  const ready = await fetch(gateway, { signal: AbortSignal.timeout(1000) }).catch(() => null);
  if (ready?.ok) break;
  await setTimeout(250);
}

const created = await register();
assert.deepEqual(await register(), created);
console.log(`HTTP 202 pending_activation. Retry returned the same registration UUID (${created.uuid}).`);
