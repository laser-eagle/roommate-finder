import assert from 'node:assert/strict'
import { text } from 'node:stream/consumers'
import { after, before, test } from 'node:test'
import { chromium, expect } from '@playwright/test'

const baseURL = process.env.DOCS_PORTAL_URL || 'https://docs.roommatefinder.local/'
let browser
before(async () => { browser = await chromium.launch({ channel: process.env.DOCS_BROWSER_CHANNEL }) })
after(async () => { await browser?.close() })

test('directory filters survive Back and Forward without reloading the application', async () => {
  const page = await browser.newPage({ baseURL })
  try {
    let documents = 0
    page.on('request', request => { if (request.resourceType() === 'document') documents++ })
    await page.goto('/')
    const filter = page.getByRole('searchbox', { name: 'Filter services' })
    await expect(page.getByRole('columnheader')).toHaveText(['Service', 'Responsibility'])
    await filter.fill('authorization')
    await page.getByRole('table').getByRole('link', { name: 'Authorization', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Authorization')
    await page.goBack()
    await expect(filter).toHaveValue('authorization')
    await page.goForward()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Authorization')
    assert.equal(documents, 1)
  } finally { await page.close() }
})

test('service flowcharts render inline and download as standalone Mermaid files', async () => {
  const page = await browser.newPage({ baseURL })
  try {
    await page.goto('/?group=diagrams')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Services')
    const nav = page.getByRole('navigation', { name: 'Documentation sections' })
    await expect(nav.getByRole('link', { name: 'Flowcharts', exact: true })).toHaveCount(0)
    const main = page.getByRole('main')
    const workflows = [
      ['Authentication', 'Password sign-in', 'password-sign-in', 'POST /api/auth/login'],
      ['Authentication', 'Session lookup', 'session-lookup', 'GET /api/auth/session'],
      ['Authentication', 'Sign-out', 'sign-out', 'POST /api/auth/logout'],
      ['Authorization', 'Authorization flow', 'authorization-process', 'Receiving service requests a decision'],
    ]
    for (const [owner, title, file, start] of workflows) {
      await nav.getByRole('link', { name: owner, exact: true }).click()
      await expect(main.getByRole('heading', { name: 'Flowcharts' })).toBeVisible()
      await main.getByRole('link', { name: title, exact: true }).click()
      await expect(main.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(main.locator('.breadcrumb').getByRole('link', { name: owner })).toHaveAttribute('href', '/?service=' + owner.toLowerCase())
      await expect(nav.locator('a[aria-current="page"]')).toHaveText(title)
      const svg = main.locator('article pre.mermaid > svg')
      await expect(svg).toBeVisible()
      await expect(svg.locator('title').first()).toHaveText(title)
      await expect(svg).toContainText(start)
      for (const width of [390, 1536]) {
        await page.setViewportSize({ width, height: 864 })
        const sizes = await svg.evaluate(el => ({
          rendered: el.getBoundingClientRect().width,
          intrinsic: el.viewBox.baseVal.width,
          available: el.parentElement.getBoundingClientRect().width,
        }))
        assert.ok(Math.abs(sizes.rendered - Math.min(sizes.intrinsic, sizes.available)) < 1, title + ' at ' + width + 'px')
      }
      await expect(main.getByRole('group', { name: 'Diagram zoom' })).toHaveCount(0)
      const source = main.getByRole('link', { name: 'Download source' })
      const filename = file + '.mmd'
      await expect(source).toHaveAttribute('href', '/services/' + owner.toLowerCase() + '/docs/flowcharts/' + filename)
      const [download] = await Promise.all([page.waitForEvent('download'), source.click()])
      assert.equal(download.suggestedFilename(), filename)
      const mermaid = await text(await download.createReadStream())
      assert.match(mermaid, /^flowchart\s/m)
      if (owner === 'Authentication') assert.deepEqual(mermaid.match(/(?:GET|POST) \/api\/auth\/\w+/g), [start])
    }
  } finally { await page.close() }
})

test('the former authentication chart links to the three workflows', async () => {
  const page = await browser.newPage({ baseURL })
  try {
    await page.goto('/?doc=services%2Fauthentication%2Fdocs%2Fflowcharts%2Fauthentication-process.mmd')
    const guide = page.locator('article')
    await expect(guide.getByRole('heading', { level: 1 })).toHaveText('How browser authentication works')
    for (const workflow of ['Password sign-in', 'Session lookup', 'Sign-out']) {
      await expect(guide.getByRole('link', { name: workflow, exact: true })).toBeVisible()
    }
  } finally { await page.close() }
})

test('an endpoint description is searchable and visible next to its route and fields', async () => {
  const page = await browser.newPage({ baseURL })
  try {
    await page.goto('/?group=api')
    await page.getByRole('searchbox', { name: 'Filter this collection' }).fill('verification link to that address')
    const endpoint = page.locator('.endpoint-row[href*="services%2Faccounts"][href$="#addEmail"]')
    await expect(endpoint).toContainText('Add an email address')
    await endpoint.click()
    const operation = page.locator('section.operation').filter({ has: page.locator('#addEmail') })
    await expect(operation).toContainText('The link expires after 24 hours.')
    await expect(operation).toContainText('Address that will receive the verification link.')
    await expect(page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Add an email address' })).toBeVisible()
  } finally { await page.close() }
})

test('endpoint search opens an operation and its URL survives refresh', async () => {
  const page = await browser.newPage({ baseURL })
  try {
    await page.goto('/?group=api')
    await expect(page.locator('.endpoint-row').first()).toBeVisible()
    const shell = await page.evaluate(() => performance.timeOrigin)
    await page.keyboard.press('Control+k')
    await page.getByRole('searchbox', { name: 'Search all documentation' }).fill('POST /internal/authorization/decisions')
    await page.locator('#search-results a[href$="#checkAccess"]').first().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('#checkAccess')).toBeInViewport()
    assert.equal(await page.evaluate(() => performance.timeOrigin), shell)
    await page.reload()
    await expect(page.locator('#checkAccess')).toBeInViewport()
  } finally { await page.close() }
})

test('the reader shows copyable requests, JSON responses, and empty successes', async () => {
  const page = await browser.newPage({ baseURL, permissions: ['clipboard-read', 'clipboard-write'] })
  try {
    await page.goto('/?doc=services%2Faccounts%2Faccount.openapi.json#addEmail')
    const operation = id => page.locator('section.operation').filter({ has: page.locator('#' + id) })
    const add = operation('addEmail')
    await expect(page.locator('article')).toContainText('Base URL https://roommatefinder.local/api')
    const request = add.locator('.codebox').filter({ hasText: 'https://roommatefinder.local/api/account/emails' })
    const copy = request.getByRole('button', { name: 'Copy code' })
    await copy.click()
    await expect(copy).toHaveText('Copied')
    const clipboard = await page.evaluate(() => navigator.clipboard.readText())
    assert.equal(clipboard.replaceAll('\r\n', '\n'), await request.locator('code').textContent())
    await expect(add.getByText('HTTP/1.1 204 No Content', { exact: true })).toBeVisible()
    const list = operation('loadEmails')
    await expect(list.locator('.response pre code').first()).toContainText('"primary": true')
    const conflict = add.locator('.response').filter({ has: page.getByText('409', { exact: true }) })
    await conflict.getByText('Example error response').click()
    await expect(conflict.locator('pre code')).toContainText('A verification link is already active')
    for (const contract of ['profiles/profile', 'gateway/account']) {
      await page.goto('/?doc=' + encodeURIComponent('services/' + contract + '.openapi.json') + '#setFullName')
      const rename = operation('setFullName')
      await expect(rename.locator('h2 code')).toHaveText('/profile/name')
      await expect(rename.locator('.codebox').first()).toContainText("PATCH 'https://roommatefinder.local/api/profile/name'")
    }
    await page.goto('/?doc=services%2Fauthorization%2Fdocs%2Fauthorization.openapi.json#checkAccess')
    const decision = operation('checkAccess')
    await expect(decision.locator('.response pre code').filter({ hasText: '"allowed": true' })).toBeVisible()
    await expect(decision.locator('.response pre code').filter({ hasText: '"allowed": false' })).toBeVisible()
  } finally { await page.close() }
})

test('the sidebar keeps its position and becomes a keyboard-accessible drawer on phones', async () => {
  const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } })
  try {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Documentation sections' })
    await expect(nav).toBeVisible()
    const sidebar = page.locator('#desktop-nav')
    const left = await sidebar.boundingBox()
    const main = await page.locator('main').boundingBox()
    assert.ok(left.x + left.width <= main.x + 1)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    assert.ok(Math.abs((await sidebar.boundingBox()).y - left.y) < 1)
    await page.setViewportSize({ width: 585, height: 686 })
    await expect(nav).toBeVisible()
    assert.ok((await nav.boundingBox()).width < 170)
    await page.setViewportSize({ width: 390, height: 844 })
    const menu = page.getByRole('button', { name: 'Open navigation' })
    await menu.click()
    await expect(nav).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeFocused()
    await menu.click()
    await nav.getByRole('link', { name: 'Authentication', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Authentication')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await menu.click()
    await expect(nav.getByRole('link', { name: 'Password sign-in', exact: true })).toBeVisible()
  } finally { await page.close() }
})

test('a superseded article request is cancelled', { timeout: 20000 }, async () => {
  const page = await browser.newPage({ baseURL })
  const article = '/_pages/docs/local-development.md.html'
  const { promise: resume, resolve: release } = Promise.withResolvers()
  try {
    await page.route('**' + article, async route => {
      await resume
      await route.fulfill({ contentType: 'text/html', body: '<h1>Delayed guide</h1>' })
    })
    await page.goto('/')
    const started = page.waitForRequest(request => request.url().endsWith(article))
    await page.getByRole('link', { name: 'Run the application locally' }).click()
    await started
    const cancelled = page.waitForEvent('requestfailed', request => request.url().endsWith(article))
    await page.getByRole('navigation', { name: 'Documentation sections' }).getByRole('link', { name: 'Services' }).click()
    release()
    await cancelled
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Services')
  } finally { release(); await page.close() }
})
