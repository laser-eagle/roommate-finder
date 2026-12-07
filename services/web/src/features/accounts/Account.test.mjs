import assert from 'node:assert/strict'
import test from 'node:test'
import { Account } from './Account.ts'
import { PermissionDeniedError } from './permission.ts'

const owner = { accountUuid: 'owner', email: 'primary@example.test', emailVerified: true,
  fullName: 'Old Name', permissions: ['emails.read', 'profile.updateFullName', 'emails.add', 'emails.makePrimary'] }

test('concurrent loads and return visits reuse even an empty email list', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ emails: [] }))
  const account = new Account(owner)
  await Promise.all([account.emails.load(), account.emails.load()])
  account.updateSession(owner)
  assert.deepEqual(await account.emails.load(), [])
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(fetch.mock.calls[0].arguments[0], '/api/account/emails')
  account.updateSession({ ...owner, permissions: [] })
  assert.equal(account.emails.getSnapshot().items, undefined)
  await assert.rejects(account.emails.load(), PermissionDeniedError)
  await assert.rejects(account.profile.setFullName('Denied'), PermissionDeniedError)
  assert.equal(fetch.mock.callCount(), 1)
})

test('each email mutation refreshes the shared list before the next visit', async t => {
  const first = { uuid: 'first', email: owner.email, primary: true, verified: true, canResend: false }
  const second = { uuid: 'second', email: 'other@example.test', primary: false, verified: true, canResend: false }
  const added = { uuid: 'new', email: 'new@example.test', primary: false, verified: false, canResend: false }
  let rows = [first, second]
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push([init.method, url])
    if (init.method === 'GET') return Response.json({ emails: rows })
    if (init.method === 'POST') {
      assert.deepEqual(JSON.parse(init.body), { email: added.email })
      rows = [...rows, added]
    } else {
      rows = rows.map(row => ({ ...row, primary: row.uuid === second.uuid }))
    }
    return new Response(null, { status: 204 })
  })
  const { emails } = new Account(owner)
  await emails.load()
  await emails.add(added.email)
  assert.deepEqual(emails.getSnapshot().items, rows)
  await emails.makePrimary(second.uuid)
  assert.deepEqual(await emails.load(), rows)
  const path = '/api/account/emails'
  assert.deepEqual(requests, [['GET', path], ['POST', path], ['GET', path],
    ['PUT', path + '/second/primary'], ['GET', path]])
})

test('read-only viewers cannot mutate, and rejected writes preserve cached emails', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ emails: [] }))
  const account = new Account({ ...owner, permissions: ['emails.read'] })
  const cached = await account.emails.load()
  await assert.rejects(account.emails.add('new@example.test'), PermissionDeniedError)
  await assert.rejects(account.emails.makePrimary('id'), PermissionDeniedError)
  assert.equal(fetch.mock.callCount(), 1)
  account.updateSession(owner)
  fetch.mock.mockImplementation(async () => new Response(null, { status: 403 }))
  await assert.rejects(account.emails.makePrimary('id'), PermissionDeniedError)
  assert.equal(await account.emails.load(), cached)
  assert.equal(fetch.mock.callCount(), 2)
})

test('a failed read after a committed mutation can retry without repeating the write', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, init) =>
    new Response(null, { status: init.method === 'POST' ? 204 : 503 }))
  const { emails } = new Account(owner)
  await emails.add('new@example.test')
  assert.equal(emails.getSnapshot().refreshFailed, true)
  fetch.mock.mockImplementation(async () => Response.json({ emails: [] }))
  assert.deepEqual(await emails.load(), [])
  assert.deepEqual(fetch.mock.calls.map(call => call.arguments[1].method), ['POST', 'GET', 'GET'])
})

test('name uses the confirmed value and maps gateway denials', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ fullName: 'New Name' }))
  const account = new Account(owner)
  await account.profile.setFullName(' New Name ')
  assert.equal(account.profile.fullName, 'New Name')
  const [url, init] = fetch.mock.calls[0].arguments
  assert.equal(url, '/api/profile/name')
  assert.equal(init.method, 'PATCH')
  assert.deepEqual(JSON.parse(init.body), { fullName: ' New Name ' })
  fetch.mock.mockImplementation(async () => new Response(null, { status: 403 }))
  await assert.rejects(account.profile.setFullName('Denied'), PermissionDeniedError)
  assert.equal(account.profile.fullName, 'New Name')
})

test('failed loads can retry and disposed instances discard outstanding reads', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  const account = new Account(owner)
  await assert.rejects(account.emails.load())
  const pending = Promise.withResolvers()
  fetch.mock.mockImplementation(() => pending.promise)
  const read = account.emails.load()
  account.dispose()
  pending.resolve(Response.json({ emails: [] }))
  await assert.rejects(read)
  assert.equal(account.emails.getSnapshot().items, undefined)
  await assert.rejects(account.emails.load(), PermissionDeniedError)
})
