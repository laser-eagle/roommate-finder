import { expect, test, type Page } from '@playwright/test'

async function openApp(page: Page, path: string) {
  const documents: string[] = []
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.push(request.url())
  })
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  const header = await page.locator('header.site-header').elementHandle()
  return async () => {
    expect(documents).toHaveLength(1)
    expect(await header!.evaluate(element => element === document.querySelector('header.site-header'))).toBe(true)
  }
}

test('public links, listing filters and browser history stay in one document', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ status: 401 }))
  const checkDocument = await openApp(page, '/roommates')
  await page.getByRole('link', { name: 'Community', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Community', exact: true })).toBeVisible()
  await checkDocument()
  await page.getByRole('link', { name: 'View the Capitol Hill room' }).click()
  await page.getByRole('link', { name: 'Capitol Hill', exact: true }).click()
  const location = page.getByRole('searchbox', { name: 'Location' })
  await expect(location).toHaveValue('Capitol Hill')
  await page.getByRole('link', { name: 'Homes', exact: true }).click()
  await expect(location).toHaveValue('')
  await page.goBack()
  await expect(location).toHaveValue('Capitol Hill')
  await page.goForward()
  await expect(location).toHaveValue('')
  await page.getByRole('link', { name: 'Sign up', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await checkDocument()
})

test('account sections, manager layouts and listing creation share the signed-in session', async ({ page }) => {
  let signedIn = true
  await page.route('**/api/auth/session', route => signedIn
    ? route.fulfill({ json: { accountUuid: 'fixture', email: 'renter@example.test', emailVerified: true } })
    : route.fulfill({ status: 401 }))
  await page.route('**/api/auth/logout', route => {
    signedIn = false
    return route.fulfill({ status: 204 })
  })
  const checkDocument = await openApp(page, '/listings')
  await page.getByRole('button', { name: /^Save / }).first().click()
  await page.getByRole('link', { name: /Saved.*1/ }).click()
  await expect(page.getByRole('heading', { name: 'Saved homes' })).toBeVisible()
  await page.getByRole('link', { name: 'Your account' }).click()
  await page.getByRole('link', { name: 'Housing preferences' }).click()
  const budget = page.getByRole('spinbutton', { name: /Maximum monthly cost/ })
  await budget.fill('1895')
  await page.getByRole('link', { name: 'Notifications' }).click()
  await page.goBack()
  await expect(budget).toHaveValue('1895')

  await page.getByRole('link', { name: 'For managers' }).click()
  await page.getByRole('link', { name: 'Workspace', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Listings', exact: true })).toBeVisible()
  await page.getByRole('link', { name: /Vacant units/ }).click()
  await expect(page.getByRole('heading', { name: 'Vacant units' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/managers\?view=workspace$/)
  await page.getByRole('link', { name: 'Add listing' }).click()
  await expect(page).toHaveURL(/\/listings\/create$/)
  await page.getByLabel('Listing name').fill('Navigation test draft')
  await page.getByLabel('Neighborhood and city').fill('Ballard, Seattle')
  await page.getByLabel('Monthly base rent').fill('1200')
  await page.getByLabel('Available from').fill('2027-01-01')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page).toHaveURL(/\/managers$/)
  await expect(page.getByText('Navigation test draft', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Find a home' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await checkDocument()
})

test('retry and sign-in return to the requested page without restarting the app', async ({ page }) => {
  let sessionStatus = 503
  await page.route('**/api/auth/session', route => sessionStatus === 200
    ? route.fulfill({ json: { accountUuid: 'fixture', email: 'renter@example.test', emailVerified: true } })
    : route.fulfill({ status: sessionStatus }))
  await page.route('**/api/auth/login', route => {
    sessionStatus = 200
    return route.fulfill({ status: 204 })
  })
  const checkDocument = await openApp(page, '/listing/create')
  await expect(page.getByRole('alert')).toHaveText('Could not check sign-in.')
  sessionStatus = 401
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByLabel('Email', { exact: true }).fill('renter@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Create Listing' })).toBeVisible()
  await page.getByRole('link', { name: 'Cancel' }).click()
  await expect(page.getByRole('heading', { name: 'Find a home' })).toBeVisible()
  await checkDocument()
})

test('sign-in restores a listing query and scrolls to its original fragment', async ({ page }) => {
  let signedIn = false
  await page.route('**/api/auth/session', route => signedIn
    ? route.fulfill({ json: { accountUuid: 'fixture', email: 'renter@example.test', emailVerified: true } })
    : route.fulfill({ status: 401 }))
  await page.route('**/api/auth/login', route => {
    signedIn = true
    return route.fulfill({ status: 204 })
  })
  const listing = '/listings/green-lake-studio?review=1#cost-heading'
  const checkDocument = await openApp(page, listing)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Email', { exact: true }).fill('renter@example.test')
  await page.getByLabel('Password', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(listing)
  await expect(page.getByRole('heading', { name: 'The full cost' })).toBeInViewport()
  await checkDocument()
})

test('verification and password reset clear the token and continue in the same document', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ status: 401 }))
  await page.route('**/api/registration/verify-email', route => route.fulfill({ json: { status: 'active' } }))
  const checkVerification = await openApp(page, '/verify-email#test-token')
  await page.getByRole('button', { name: 'Activate account' }).click()
  await expect(page).toHaveURL('/verify-email')
  await page.getByRole('link', { name: 'Browse homes' }).click()
  await checkVerification()

  await page.route('**/api/registration/reset-password', route => route.fulfill({ status: 200 }))
  const checkReset = await openApp(page, '/reset-password#test-token')
  await page.getByLabel('New password', { exact: true }).fill('test password for navigation')
  await page.getByLabel('Confirm new password').fill('test password for navigation')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page).toHaveURL('/reset-password')
  await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await checkReset()
})
