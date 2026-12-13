import assert from 'node:assert/strict'

async function checkGraphScrolling(page) {
  const map = page.getByRole('region', { name: 'Scrollable graph map' })
  for (const viewport of [{ width: 1280, height: 720 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport)
    await page.waitForFunction(() =>
      document.getElementById('drawing').viewBox.baseVal.width === Math.max(320, document.getElementById('map').clientWidth))
    const fitsViewport = await page.evaluate(() => {
      const root = document.scrollingElement
      return root.scrollHeight === root.clientHeight && root.scrollWidth === root.clientWidth
    })
    assert.ok(fitsViewport, `Page should fit the ${viewport.width} × ${viewport.height} viewport`)
    await map.evaluate(el => { el.scrollTop = 0 })
    await map.focus()
    await page.keyboard.press('End')
    await page.waitForFunction(() => {
      const map = document.getElementById('map')
      return map.scrollTop > 0 && map.scrollTop + map.clientHeight >= map.scrollHeight - 1
    }, null, { timeout: 3000 })
    assert.equal(await page.evaluate(() => window.scrollY), 0)
  }
}

export async function checkGraphMap(page) {
  const account = { kind: 'Account', id: '01', key: 'Account/01' }
  const profile = { kind: 'Profile', id: '02', key: 'Profile/02' }
  let linked = false, offline = false
  const accountNodes = [account]
  let lastLimits
  await page.route('**/api/local/graph?*', async route => {
    lastLimits = new URL(route.request().url()).searchParams
    if (offline) return route.fulfill({ status: 503, json: { error: 'Offline' } })
    const nodes = accountNodes.slice(0, Number(lastLimits.get('accounts')))
    if (+lastLimits.get('profiles') > 0 && linked) nodes.push(profile)
    const edges = nodes.includes(account) && nodes.includes(profile) ? [
      { source: account.key, type: 'owns', target: profile.key },
      { source: profile.key, type: 'owned_by', target: account.key }
    ] : []
    return route.fulfill({ json: { nodes, edges } })
  })
  await page.clock.install()
  await page.getByRole('link', { name: 'Live graph' }).click()
  const gear = page.getByLabel('Graph settings', { exact: true })
  const accounts = page.getByLabel('Accounts', { exact: true })
  await page.locator('.entity.account').waitFor()
  assert.equal(await accounts.isVisible(), false)
  assert.match(await page.locator('#updated + #connection').textContent(), /^Live$/)
  assert.equal(lastLimits.get('accounts'), '10')
  assert.equal(lastLimits.get('profiles'), '10')
  linked = true
  await page.clock.fastForward(5100)
  await page.locator('.entity.profile').waitFor()
  assert.deepEqual(await page.locator('.entity text:first-of-type').allTextContents(), ['Account', 'Profile'])
  assert.deepEqual(await page.locator('.edge text').allTextContents(), ['owns', 'owned_by'])
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  offline = true
  await page.clock.fastForward(5100)
  await page.getByText('Disconnected · Retrying').waitFor()
  assert.equal(await page.locator('.entity').count(), 2)
  offline = false
  for (let number = 2; number <= 10; number++) {
    const id = String(number).padStart(2, '0')
    accountNodes.push({ kind: 'Account', id, key: 'Account/' + id })
  }
  await page.clock.fastForward(5100)
  await page.locator('.entity.account').nth(9).waitFor()
  await checkGraphScrolling(page)
  await gear.focus()
  await page.keyboard.press('Enter')
  await accounts.fill('0')
  await page.locator('.entity.account').first().waitFor({ state: 'detached' })
  assert.equal(await page.locator('.entity text:first-of-type').textContent(), 'Profile')
  assert.equal(lastLimits.get('accounts'), '0')
  await page.getByLabel('Profiles', { exact: true }).fill('0')
  await page.getByText('No nodes match these limits.').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await accounts.isVisible(), false)
  assert.equal(await gear.evaluate(el => el === document.activeElement), true)
  await gear.click()
  await page.locator('#map').click()
  assert.equal(await accounts.isVisible(), false)
  await page.reload()
  await page.getByText('No nodes match these limits.').waitFor()
  await gear.click()
  assert.equal(await accounts.inputValue(), '0')
  assert.equal(await page.getByLabel('Profiles', { exact: true }).inputValue(), '0')
}
