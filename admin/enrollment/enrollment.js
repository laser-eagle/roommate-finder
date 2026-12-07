'use strict';

const form = document.querySelector('#token-request');
const status = document.querySelector('#request-status');
const submit = form.querySelector('button');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!form.reportValidity() || submit.disabled) return;
  if (location.origin !== 'https://admin.roommatefinder.eu') {
    status.textContent = 'Open https://admin.roommatefinder.eu to request your token securely.';
    return;
  }
  submit.disabled = true;
  status.textContent = 'Submitting your request…';
  status.classList.remove('error');
  try {
    const response = await fetch('/admin/request-token', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-Requested-With': 'RoommateEnrollment'},
      credentials: 'omit',
      body: JSON.stringify({email: form.elements.email.value.trim()}),
      signal: AbortSignal.timeout(55000),
    });
    if (response.status === 429) throw new Error('Too many requests. Wait a minute, then try again.');
    if (response.status === 400 || response.status === 403) {
      throw new Error('Check your email address, refresh this page, and try again.');
    }
    if (!response.ok) throw new Error('Token requests are temporarily unavailable. Try again later.');
    const result = await response.json();
    if (typeof result.message !== 'string') throw new Error('Unexpected response. Try again later.');
    status.textContent = result.message + ' Check your inbox and spam folder.';
  } catch (error) {
    status.classList.add('error');
    status.textContent = error.name === 'TimeoutError' || error instanceof TypeError
      ? 'The request could not be confirmed. Check your email before trying again.'
      : error.message;
  } finally {
    submit.disabled = false;
  }
});
