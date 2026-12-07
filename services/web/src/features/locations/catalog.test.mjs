import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, mock, test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { findCities, findNeighborhoods, neighborhoodToken, resolveCity } from './catalog.ts'

const assets = new URL('../../../public/', import.meta.url)
mock.method(globalThis, 'fetch', async path => {
  const bytes = await readFile(new URL(path.slice(1), assets))
  return new Response(path.includes('/cities-') ? gunzipSync(bytes) : bytes)
})
after(() => mock.restoreAll())

test('search covers all three regions, ambiguous names, small places, and alternative spellings', async () => {
  for (const [query, label] of [
    ['Seattle, Washington', 'Seattle, WA'], ['london, uk', 'London, England, UK'],
    ['paris, france', 'Paris, Île-de-France, France'], ['Paris, TX', 'Paris, TX'],
    ['munich, germany', 'München, Bayern, Germany'], ['Y, France', 'Y, Hauts-de-France, France'],
  ]) assert.ok((await findCities(query)).some(option => option.label === label), query)
  for (const prefix of ['s', 'sa', 'saint']) {
    const matches = await findCities(prefix)
    assert.equal(matches.length, 10)
    assert.equal(new Set(matches.map(x => x.id)).size, 10)
  }
  assert.match((await findCities('lodz, poland'))[0].label, /Łódź/)
  assert.deepEqual(await findCities('Toronto, Canada'), [])
})

test('existing city labels resolve to scoped neighborhoods and exclude selections', async () => {
  const seattle = await resolveCity('Seattle, WA')
  assert.ok(seattle)
  assert.equal(await resolveCity('Seattle'), seattle)
  for (const name of ['Ballard', 'Fremont', 'Wallingford']) {
    assert.ok((await findNeighborhoods(seattle, name, [])).some(option => option.label === name))
    assert.ok(!(await findNeighborhoods(seattle, name, [name])).some(option => option.label === name))
  }
  const london = await resolveCity('London, England, UK')
  assert.ok((await findNeighborhoods(london, 'soho', [])).some(option => option.label === 'Soho'))
  assert.ok(!(await findNeighborhoods(london, 'Wallingford', [])).some(option => option.label === 'Wallingford'))
  assert.equal(await resolveCity('London'), undefined)
})

test('replacing a middle token preserves other names and quotes embedded commas', () => {
  const token = neighborhoodToken('Ballard, Fr, Wallingford', 11)
  assert.deepEqual(token.excluded, ['Ballard', 'Wallingford'])
  assert.equal(token.replace('Fremont').value, 'Ballard, Fremont, Wallingford')
  const next = token.replace('Name, East')
  assert.equal(neighborhoodToken(next.value, next.caret).query, 'Name, East')
  assert.deepEqual(neighborhoodToken(next.value, 2).excluded, ['Name, East', 'Wallingford'])
})
