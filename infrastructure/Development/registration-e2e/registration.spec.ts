import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test';
import { origin } from './origins.js';

const fullName = 'Registration Test User';
const password = 'Test account passphrase';

for (const entry of ['/login?next=%2Fsaved%3Fview%3Dlist', '/saved?view=list']) {
  test(`keeps the sign-in button busy through session confirmation from ${entry}`, async ({ page }) => {
    const email = 'renter@example.test';
    const initialCheck = Promise.withResolvers<void>();
    await page.route('**/api/auth/session', async route => {
      await initialCheck.promise;
      await route.fulfill({ status: 401 });
    });
    await page.goto(entry, { waitUntil: 'domcontentloaded' });
    if (entry.startsWith('/login')) {
      await expect(page.getByRole('button', { name: 'Checking sign-in…' })).toBeDisabled();
    } else {
      await expect(page.getByRole('main', { name: 'Loading page' })).toBeVisible();
      await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
    }
    initialCheck.resolve();
    const button = page.getByRole('button', { name: 'Sign in', exact: true });
    await expect(button).toBeEnabled();
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);

    const login = Promise.withResolvers<Route>();
    const session = Promise.withResolvers<Route>();
    await page.route('**/api/auth/login', login.resolve);
    await button.click();
    const pending = page.getByRole('button', { name: 'Signing in…' });
    await expect(pending).toBeDisabled();
    const loginRequest = await login.promise;
    await page.route('**/api/auth/session', session.resolve, { times: 1 });
    await loginRequest.fulfill({ status: 204 });

    const confirmation = await session.promise;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(pending).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email);
    await confirmation.fulfill({ json: { accountUuid: randomUUID(), email, emailVerified: true } });
    await expect(page.getByRole('heading', { name: 'Saved homes' })).toBeVisible();
    await expect(page).toHaveURL(/\/saved\?view=list$/);
  });
}

type MailpitMessage = {
  ID: string;
  Subject: string;
  To: { Address: string }[];
};

test('refreshing a protected page restores the session without showing sign-in', async ({ page }) => {
  const account = { accountUuid: randomUUID(), email: 'renter@example.test', emailVerified: true };
  await page.route('**/api/auth/session', route => route.fulfill({ json: account }));
  await page.goto('/saved?view=list', { waitUntil: 'domcontentloaded' });
  const heading = page.getByRole('heading', { name: 'Saved homes' });
  await expect(heading).toBeVisible();

  const resume = Promise.withResolvers<void>();
  await page.route('**/api/auth/session', async route => {
    await resume.promise;
    await route.fulfill({ json: account });
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('main', { name: 'Loading page' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toHaveCount(0);
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
  await expect(heading).toHaveCount(0);
  resume.resolve();
  await expect(heading).toBeVisible();
  await expect(page).toHaveURL(/\/saved\?view=list$/);
});

test('returns to the original listing after signing in', async ({ page }) => {
  const email = 'renter@example.test';
  let signedIn = false;
  await page.route('**/api/auth/session', route => signedIn
    ? route.fulfill({ json: { accountUuid: 'test-account', email, emailVerified: true } })
    : route.fulfill({ status: 401 }));
  await page.route('**/api/auth/login', route => {
    signedIn = true;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/listings/green-lake-studio?review=1', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { location.hash = 'cost-heading'; });
  const listing = page.url();
  await page.getByRole('navigation').getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(listing);
  await expect(page.getByRole('heading', { name: 'The full cost' })).toBeInViewport();
});

for (const [start, destination] of [
  ['/listings?city=Seattle#main-content', '/listings?city=Seattle#main-content'],
  ['/saved', '/listings'],
]) {
  test(`signing out from ${start} finishes at ${destination}`, async ({ page }) => {
    let signedIn = true;
    await page.route('**/api/auth/session', route => signedIn
      ? route.fulfill({ json: { accountUuid: 'test-account', email: 'renter@example.test', emailVerified: true } })
      : route.fulfill({ status: 401 }));
    await page.route('**/api/auth/logout', route => {
      signedIn = false;
      return route.fulfill({ status: 204 });
    });
    await page.goto(start, { waitUntil: 'domcontentloaded' });
    const location = page.getByRole('searchbox', { name: 'Location' });
    await location.fill('Ballard');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Sign in' })).toBeVisible();
    await expect(page).toHaveURL(new URL(destination, page.url()).href);
    await expect(location).toHaveValue(start === destination ? 'Ballard' : '');
  });
}

test('masks the signup password when the input loses focus', async ({ page }) => {
  await page.goto('/signup', { waitUntil: 'domcontentloaded' });
  const input = page.getByLabel('Password', { exact: true });
  const show = page.getByRole('button', { name: 'Show password' });
  const hide = page.getByRole('button', { name: 'Hide password' });
  await input.fill(password);
  await show.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('type', 'text');
  await hide.click();
  await expect(input).toHaveAttribute('type', 'password');

  await show.click();
  await page.getByLabel('Email', { exact: true }).click();
  await input.focus();
  await expect(input).toHaveAttribute('type', 'password');
  await input.press('Tab');
  await expect(show).toBeFocused();
  await show.press('Space');
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('type', 'text');
  await input.press('Tab');
  await expect(input).toHaveAttribute('type', 'password');
  await expect(input).toHaveValue(password);
});

async function signUp(page: Page, reason?: string): Promise<string> {
  const email = `registration-${randomUUID()}@example.test`;
  await page.goto('/signup', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Full name').fill(fullName);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  if (reason) await page.getByRole('checkbox', { name: reason }).check();
  const [response] = await Promise.all([
    page.waitForResponse(response => response.url() === new URL('/api/registration', page.url()).href && response.request().method() === 'POST'),
    page.getByRole('button', { name: 'Create account' }).click(),
  ]);
  expect(response.status(), 'POST /api/registration').toBe(202);
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  return email;
}

async function openPersonalDetails(page: Page, email: string) {
  await page.goto('/account/personal', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  const personalDetails = page.getByRole('region', { name: 'Personal details' });
  await expect(personalDetails.getByText(email, { exact: true })).toBeVisible();
  return personalDetails;
}

async function emailLink(request: APIRequestContext, email: string, path = '/verify-email', webOrigin = origin('web')): Promise<string> {
  const subject = path === '/reset-password' ? 'Reset your Roommate Finder password' : 'Verify your Roommate Finder email';
  const search = new URL('/api/v1/search', origin('mailpit'));
  search.searchParams.set('query', `to:${email}`);

  let messageId: string | undefined;
  await expect(async () => {
    const response = await request.get(search.href, { timeout: 2_000 });
    await expect(response).toBeOK();
    const { messages } = await response.json() as { messages: MailpitMessage[] };
    messageId = messages.find(({ Subject, To }) =>
      Subject === subject && To.some(({ Address }) => Address === email))?.ID;
    expect(messageId, `Expected email for ${email} in Mailpit`).toBeDefined();
  }).toPass({ timeout: 10_000 });

  const messageResponse = await request.get(`${origin('mailpit')}/api/v1/message/${messageId}`, { timeout: 2_000 });
  await expect(messageResponse).toBeOK();
  const { Text } = await messageResponse.json() as { Text: string };
  const link = Text.split(/\r?\n/)
    .map((line) => URL.parse(line.trim()))
    .find((url) => url?.origin === webOrigin && url.pathname === path && url.hash);
  if (!link) throw new Error('The Mailpit message did not include the expected local link.');
  return link.href;
}

test('30-day sessions can be signed out on all devices from account settings', async ({ page, request, playwright }) => {
  const otherEmail = await signUp(page);
  const email = await signUp(page);
  const webOrigin = new URL(page.url()).origin;
  const other = await playwright.request.newContext({ baseURL: webOrigin });
  const signIn = (device: APIRequestContext, address: string) => device.post('/api/auth/login', {
    headers: { Origin: webOrigin }, data: { email: address, password },
  });
  try {
    await openPersonalDetails(page, email);
    const cookie = (await page.context().cookies()).find(item => item.name === 'roommate_session');
    const expectedExpiry = Date.now() / 1000 + 30 * 24 * 60 * 60;
    expect(cookie?.expires).toBeGreaterThan(expectedExpiry - 60);
    expect(cookie?.expires).toBeLessThan(expectedExpiry + 60);
    expect((await signIn(request, email)).status()).toBe(204);
    expect((await signIn(other, otherEmail)).status()).toBe(204);

    // Ordinary sign-out ends only the session that requested it.
    expect((await request.post('/api/auth/logout', { headers: { Origin: webOrigin } })).status()).toBe(204);
    expect((await request.get('/api/auth/session')).status()).toBe(401);
    await expect(await page.request.get('/api/auth/session')).toBeOK();
    expect((await signIn(request, email)).status()).toBe(204);

    await page.getByRole('link', { name: 'Security & privacy' }).click();
    const signOutAll = page.getByRole('button', { name: 'Sign out of all devices', exact: true });
    const confirmation = page.getByRole('dialog', { name: 'Sign out of all devices?' });
    await signOutAll.click();
    await confirmation.getByRole('button', { name: 'Cancel' }).click();
    await expect(signOutAll).toBeFocused();
    await signOutAll.click();
    await confirmation.press('Escape');
    await expect(signOutAll).toBeFocused();
    await expect(await page.request.get('/api/auth/session')).toBeOK();
    await expect(await request.get('/api/auth/session')).toBeOK();

    await signOutAll.click();
    await confirmation.getByRole('button', { name: 'Sign out of all devices' }).click();
    await expect(page).toHaveURL(/\/listings$/);
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    expect((await page.request.get('/api/auth/session')).status()).toBe(401);
    expect((await request.get('/api/auth/session')).status()).toBe(401);
    await expect(await other.get('/api/auth/session')).toBeOK();
    expect((await signIn(page.request, email)).status()).toBe(204);
    expect((await request.post('/api/auth/logout-all', { headers: { Origin: webOrigin } })).status()).toBe(401);
    await expect(await page.request.get('/api/auth/session')).toBeOK();
  } finally {
    await other.dispose();
  }
});

test('resets a password from sign-in using the link delivered to Mailpit', async ({ page, request }) => {
  const email = await signUp(page);
  const webOrigin = new URL(page.url()).origin;
  const login = (value: string) => request.post('/api/auth/login', { headers: { Origin: webOrigin }, data: { email, password: value } });
  expect((await login(password)).status()).toBe(204);

  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  const recovery = page.getByRole('region', { name: 'Forgot password?' });
  await recovery.getByLabel('Email', { exact: true }).fill(email);
  await recovery.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const link = await emailLink(request, email, '/reset-password', webOrigin);
  const newPassword = 'New password for the recovery test';
  async function submitNewPassword() {
    await page.goto(link, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    await page.getByRole('button', { name: 'Reset password' }).click();
  }
  await submitNewPassword();
  await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password$/);
  expect((await request.get('/api/auth/session')).status()).toBe(401);
  expect((await login(password)).status()).toBe(401);
  expect((await login(newPassword)).status()).toBe(204);
  await submitNewPassword();
  await expect(page.getByRole('link', { name: 'Request a new link' })).toBeVisible();
});

test('registers a user with an unverified email and no signup reason', async ({ page }) => {
  const email = await signUp(page);
  const personalDetails = await openPersonalDetails(page, email);
  await expect(personalDetails.getByText(fullName, { exact: true })).toBeVisible();
  await expect(personalDetails.getByText('Not verified', { exact: true })).toBeVisible();
});

test('verifies the registered user from the email delivered to Mailpit', async ({ page, request }) => {
  const email = await signUp(page, 'Find a place to rent');
  const link = await emailLink(request, email);

  await page.goto(link, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Activate account' }).click();
  await expect(page.getByRole('heading', { name: 'Your account is active' })).toBeVisible();

  const personalDetails = await openPersonalDetails(page, email);
  await expect(personalDetails.getByText('Verified', { exact: true })).toBeVisible();
});

test('edits the name and promotes an added email only after verification', async ({ page, request }) => {
  const originalEmail = await signUp(page);
  const details = await openPersonalDetails(page, originalEmail);
  const newName = 'Updated Registration Name';
  const newEmail = `secondary-${randomUUID()}@example.test`;
  const emailsUrl = '/api/account/emails';
  const originHeaders = { Origin: origin('web') };

  await details.getByRole('button', { name: 'Edit name' }).click();
  await details.getByRole('textbox', { name: 'Full name' }).fill(newName);
  await details.getByRole('button', { name: 'Save name' }).click();
  await expect(details.getByText(newName, { exact: true })).toBeVisible();

  await details.getByRole('button', { name: 'Add email' }).click();
  await details.getByRole('textbox', { name: 'New email address' }).fill(newEmail);
  await details.getByRole('button', { name: 'Send verification link' }).click();
  const newRow = details.getByRole('listitem').filter({ hasText: newEmail });
  await expect(newRow.getByText('Not verified', { exact: true })).toBeVisible();
  await expect(newRow.getByRole('button')).toHaveCount(0);

  const listed = await page.request.get(emailsUrl);
  await expect(listed).toBeOK();
  const { emails } = await listed.json() as { emails: { email: string; uuid: string; primary: boolean }[] };
  const added = emails.find((entry) => entry.email === newEmail);
  expect(added?.primary).toBe(false);
  const promote = `${emailsUrl}/${added?.uuid}/primary`;
  expect((await request.put(promote, { headers: originHeaders })).status()).toBe(401);
  expect((await page.request.put(promote, { headers: { Origin: 'https://example.test' } })).status()).toBe(403);
  expect((await page.request.put(promote, { headers: originHeaders })).status()).toBe(409);

  const link = await emailLink(request, newEmail);
  expect(new URL(link).searchParams.get('purpose')).toBe('additional-email');
  await page.goto(link, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Verify email address' }).click();
  await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Personal details' }).click();
  await expect(newRow.getByText('Verified', { exact: true })).toBeVisible();
  await expect(newRow.getByText('Primary', { exact: true })).toHaveCount(0);
  await newRow.getByRole('button', { name: `Make ${newEmail} primary` }).click();
  await expect(newRow.getByText('Primary', { exact: true })).toBeVisible();
  await expect(details.getByRole('listitem').filter({ hasText: originalEmail })).toBeVisible();
  await expect(details.getByText(newName, { exact: true })).toBeVisible();

  await page.goto(await emailLink(request, originalEmail), { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Activate account' }).click();
  await expect(page.getByRole('heading', { name: 'Your account is active' })).toBeVisible();
  const session = await page.request.get('/api/auth/session');
  expect(await session.json()).toMatchObject({ email: newEmail, fullName: newName, emailVerified: true });
  const login = (email: string) => request.post('/api/auth/login', { headers: originHeaders, data: { email, password } });
  expect((await login(originalEmail)).status()).toBe(401);
  expect((await login(newEmail)).status()).toBe(204);
});
