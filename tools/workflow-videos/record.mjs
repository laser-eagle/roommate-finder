import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { firefox } from 'playwright-core';
import { showDeliveredEmail, writeLibrary } from './presentation.mjs';
import { searchHomes, shortlist } from './housing.mjs';

const site = 'https://roommatefinder.local';
const address = 'casey.' + randomBytes(5).toString('hex') + '@example.test';
const name = 'Casey Morgan';
const password = randomBytes(24).toString('base64url');
const output = resolve('videos');
const clips = [];
const size = { width: 1280, height: 800 };

async function caption(page, text, hold = 1600) {
  await page.evaluate(text => {
    let label = document.querySelector('[data-recorder-caption]');
    if (!label) {
      label = document.createElement('div');
      label.dataset.recorderCaption = '';
      label.style.cssText = 'position:fixed;bottom:12px;left:16px;max-width:90vw;z-index:2147483647;pointer-events:none;background:#152524;color:white;padding:10px 16px;border-radius:6px;font:600 17px/1.4 system-ui';
      document.body.append(label);
    }
    label.textContent = text;
  }, text);
  await pause(hold); // Reading time in the clip.
}

async function submit(page, path, label, expected) {
  const [reply] = await Promise.all([
    page.waitForResponse(r => r.url() === site + path && r.request().method() === 'POST'),
    page.getByRole('button', { name: label, exact: true }).click(),
  ]);
  assert.equal(reply.status(), expected, label + ' response');
  return reply;
}

async function signIn(page, email) {
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await submit(page, '/api/auth/login', 'Sign in', 204);
}

async function signup(page) {
  await page.goto(site + '/signup');
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
  await caption(page, 'Create an account with a new test email address.');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email', { exact: true }).fill(address);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('checkbox', { name: 'Find a place to rent' }).check();
  await caption(page, 'Choose the renter role and submit the form.', 2100);
  const reply = await submit(page, '/api/registration', 'Create account', 202);
  assert.equal((await reply.json()).status, 'pending_activation');
  await page.getByRole('heading', { name: 'Check your email' }).waitFor();
  await caption(page, 'Registration accepted. The account is waiting for email verification.', 3200);
}

async function activation(page) {
  await showDeliveredEmail(page, address, site);
  await caption(page, 'Open the verification link from the delivered email.', 3000);
  await page.getByRole('link', { name: 'Open verification link' }).click();
  await page.getByRole('heading', { name: 'Verify your email' }).waitFor();
  await caption(page, 'Confirm ownership of this email address.');
  const reply = await submit(page, '/api/registration/verify-email', 'Activate account', 200);
  assert.equal((await reply.json()).status, 'active');
  await page.getByRole('heading', { name: 'Your account is active' }).waitFor();
  await caption(page, 'The account is active and its email address is verified.', 3200);
}

async function session(page) {
  await page.goto(site + '/account/personal');
  await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  await caption(page, 'Personal details requires a signed-in account.');
  await page.getByLabel('Email', { exact: true }).fill(address);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await caption(page, 'Sign in with the account from the first two videos.');
  await submit(page, '/api/auth/login', 'Sign in', 204);
  const details = page.getByRole('region', { name: 'Personal details' });
  await details.getByText(name, { exact: true }).waitFor();
  await details.getByText(address, { exact: true }).waitFor();
  await details.getByText('Verified', { exact: true }).waitFor();
  await caption(page, 'Personal details shows the verified account.', 2000);
  await page.reload();
  await details.getByText(address, { exact: true }).waitFor();
  const session = await page.evaluate(async () => {
    const response = await fetch('/api/auth/session');
    return { status: response.status, user: await response.json() };
  });
  assert.equal(session.status, 200);
  assert.equal(session.user.email, address);
  assert.equal(session.user.emailVerified, true);
  await caption(page, 'The session survives a page reload. Now sign out.', 2100);
  await submit(page, '/api/auth/logout', 'Sign out', 204);
  await page.getByRole('heading', { name: 'Find a home' }).waitFor();
  await caption(page, 'Sign-out returns to the listings page.');
  await page.goto(site + '/account/personal');
  await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  assert.equal(await page.evaluate(async () => (await fetch('/api/auth/session')).status), 401);
  await caption(page, 'The session has ended. Personal details requires sign-in again.', 3200);
}

async function changeSignInEmail(page) {
  const second = address.replace('casey.', 'casey.new.');
  await page.goto(site + '/account/personal');
  await signIn(page, address);
  const details = page.getByRole('region', { name: 'Personal details' });
  const row = email => details.getByRole('listitem').filter({ has: page.getByText(email, { exact: true }) });
  await row(address).getByText('Primary', { exact: true }).waitFor();
  await caption(page, 'Add a second address to use for sign-in.');
  await details.getByRole('button', { name: 'Add email' }).click();
  await details.getByLabel('New email address').fill(second);
  await submit(page, '/api/account/emails', 'Send verification link', 204);
  await row(second).getByText('Not verified', { exact: true }).waitFor();
  assert.equal(await row(second).getByRole('button', { name: /primary/i }).count(), 0);
  await caption(page, 'The new address is waiting for verification.');
  await showDeliveredEmail(page, second, site, 'additional-email');
  await caption(page, 'Open the message delivered to the new address.');
  await page.getByRole('link', { name: 'Open verification link' }).click();
  await submit(page, '/api/account/emails/verify', 'Verify email address', 204);
  await page.getByRole('heading', { name: 'Email verified' }).waitFor();
  await page.getByRole('link', { name: 'Go to Personal details' }).click();
  await row(second).getByText('Verified', { exact: true }).waitFor();
  await caption(page, 'The address is verified. Make it the primary sign-in address.');
  await row(second).getByRole('button', { name: 'Make ' + second + ' primary' }).click();
  await row(second).getByText('Primary', { exact: true }).waitFor();
  assert.equal(await row(address).getByText('Primary', { exact: true }).count(), 0);
  await caption(page, 'The primary badge moved. Sign out and try the new address.');
  await submit(page, '/api/auth/logout', 'Sign out', 204);
  await page.getByRole('heading', { name: 'Find a home' }).waitFor();
  await page.goto(site + '/account/personal');
  await signIn(page, second);
  await row(second).getByText('Primary', { exact: true }).waitFor();
  await details.getByText(name, { exact: true }).waitFor();
  const identity = await page.evaluate(async () => {
    const response = await fetch('/api/auth/session');
    if (!response.ok) throw new Error('Could not load the new session.');
    return response.json();
  });
  assert.equal(identity.email, second);
  assert.equal(identity.emailVerified, true);
  await caption(page, 'Sign-in succeeded with the new address. The original address is still on the account.', 3200);
}

async function record(browser, file, title, description, workflow) {
  const context = await browser.newContext({ viewport: size, recordVideo: { dir: output, size } });
  await context.route('**/*', route => new URL(route.request().url()).origin === site ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const video = page.video();
  try { await workflow(page); }
  catch (error) {
    throw new Error(title + ': ' + error.message.replace(/(\/verify-email[^\s#]*#)[^\s"']+/g, '$1[redacted]'));
  } finally { await context.close(); }
  await rename(await video.path(), join(output, file));
  clips.push({ file, title, description });
  console.log('Recorded: ' + title);
}

await mkdir(output);
const browser = await firefox.launch({
  firefoxUserPrefs: { 'network.dns.forceResolve': '10.0.2.2', 'network.trr.mode': 5, 'network.proxy.type': 0 },
  slowMo: 180,
});
try {
  await record(browser, '01-registration.webm', 'Create an account', 'A renter signs up and receives the email verification prompt.', signup);
  await record(browser, '02-email-activation.webm', 'Activate the account', 'An email delivered to Mailpit opens the verification page. The website confirms activation.', activation);
  await record(browser, '03-password-session.webm', 'Sign in and sign out', 'A verified account opens personal details, survives a reload, and signs out. The private page then requires sign-in.', session);
  await record(browser, '04-home-search.webm', 'Find a home within budget', 'Filter the sample Seattle listings, adjust the monthly budget, and check the rent, utilities, and deposit on the listing.', page => searchHomes(page, site, caption));
  await record(browser, '05-saved-homes.webm', 'Save and revisit a shortlist', 'Save two sample homes, reload the shortlist in the same tab, and remove one home.', page => shortlist(page, site, caption, p => signIn(p, address)));
  await record(browser, '06-sign-in-email.webm', 'Change the sign-in email', 'Add an address, verify the delivered email, make the address primary, and sign in with it.', changeSignInEmail);
  await writeLibrary(output, clips);
  const player = await browser.newPage();
  await player.goto(pathToFileURL(join(output, 'index.html')).href);
  for (const [index, clip] of clips.entries()) {
    const video = player.locator('video').nth(index);
    await video.evaluate(v => { v.muted = true; return v.play(); });
    await player.waitForFunction(i => document.querySelectorAll('video')[i].currentTime > 0.5, index, { timeout: 15000 });
    const meta = await video.evaluate(v => { v.pause(); return { width: v.videoWidth, height: v.videoHeight, seconds: v.duration }; });
    assert.equal(meta.width, size.width);
    assert.equal(meta.height, size.height);
    assert.ok(Number.isFinite(meta.seconds) && meta.seconds > 4, 'Incomplete video: ' + clip.file);
    Object.assign(clip, meta, { bytes: (await stat(join(output, clip.file))).size });
  }
  await writeFile(join(output, 'manifest.json'), JSON.stringify({ guest: hostname(), browser: 'Firefox ' + browser.version(),
    recordedAt: new Date().toISOString(), origin: site, clips }, null, 2));
  console.log('All ' + clips.length + ' videos passed workflow and playback checks on ' + hostname() + '.');
} finally { await browser.close(); }
