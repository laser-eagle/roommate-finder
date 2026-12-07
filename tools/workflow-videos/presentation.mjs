import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

const mailpit = 'http://10.0.2.2:38025';
async function mailJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.ok(response.ok, 'Mailpit returned HTTP ' + response.status);
  return response.json();
}

export async function showDeliveredEmail(page, address, site, purpose = null) {
  const search = new URL('/api/v1/search', mailpit);
  search.searchParams.set('query', 'to:' + address);
  let message;
  for (let attempt = 0; attempt < 20; attempt++) {
    const { messages } = await mailJson(search);
    const item = messages.find(m => m.Subject === 'Verify your Roommate Finder email' && m.To.some(t => t.Address === address));
    if (item) {
      message = await mailJson(mailpit + '/api/v1/message/' + encodeURIComponent(item.ID));
      break;
    }
    await pause(500);
  }
  assert.ok(message && message.To.some(t => t.Address === address), 'Verification email did not arrive');
  const paragraphs = message.Text.trim().split(/\r?\n\s*\r?\n/);
  const link = paragraphs.map(s => URL.parse(s.trim())).find(u => u?.origin === site && u.pathname === '/verify-email' && u.hash);
  assert.ok(link, 'The message must contain a local activation link');
  assert.equal(link.searchParams.get('purpose'), purpose, 'Verification link purpose');

  // A single-message reader avoids filming unrelated mail or displaying the raw one-time token.
  await page.setContent(`<html lang="en"><head><title>Verification email</title><style>
    body{background:#f3f5f3;color:#192c29;font:20px/1.5 system-ui;margin:0}main{max-width:760px;margin:65px auto;background:white;padding:36px;border:1px solid #c4d1cb;border-radius:10px}
    header{font-size:17px;color:#4c625b}h1{font-size:32px;margin:12px 0}dl{font-size:17px;border-bottom:1px solid #ddd;padding-bottom:18px}dt{float:left;width:72px}dd{margin-left:72px}a{color:#13564d;font-weight:bold}
    </style></head><body><main><header>Mailpit · Captured test email</header><h1></h1><dl><dt>From</dt><dd></dd><dt>To</dt><dd></dd></dl><section></section></main></body></html>`);
  await page.evaluate(({ subject, from, to, paragraphs, href }) => {
    document.querySelector('h1').textContent = subject;
    const [sender, recipient] = document.querySelectorAll('dd');
    sender.textContent = from;
    recipient.textContent = to;
    for (const text of paragraphs) {
      const p = document.createElement('p');
      if (text.trim() === href) {
        const a = document.createElement('a');
        a.href = href;
        a.textContent = 'Open verification link';
        p.append(a);
      } else { p.textContent = text; }
      document.querySelector('section').append(p);
    }
  }, { subject: message.Subject, from: message.From.Address, to: address, paragraphs, href: link.href });
}

export async function writeLibrary(directory, clips) {
  const id = file => file.replace(/\.webm$/, '');
  const links = clips.map(({ title, file }) => `<li><a href="#${id(file)}">${title}</a></li>`).join('');
  const cards = clips.map(({ title, description, file }) => `<section id="${id(file)}"><h2>${title}</h2><p>${description}</p>
    <video controls preload="metadata" aria-label="${title}" src="${file}"></video></section>`).join('\n');
  await writeFile(join(directory, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Roommate Finder workflow videos</title>
<style>body{margin:0 auto;padding:24px;max-width:880px;color:#152c28;background:#fafbf9;font:17px/1.5 system-ui}h1{line-height:1.15}section{border-top:1px solid #b8c9c0;margin:32px 0}h2{margin-bottom:4px}p{margin-top:4px}video{width:100%;aspect-ratio:16/10;background:#18231f;border-radius:6px}</style></head>
<body><main><h1>Roommate Finder workflow videos</h1><nav aria-label="Choose a workflow"><ol>${links}</ol></nav>${cards}</main></body></html>`);
}
