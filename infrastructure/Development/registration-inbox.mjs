import { createServer } from 'node:http';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';

const host = '127.0.0.1';
const publicOrigin = new URL(process.env.REGISTRATION_PUBLIC_ORIGIN).origin;
const messages = [];
const escape = (text) => String(text).replace(/[&<>"']/g, (match) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[match]);

const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['AUTH', 'STARTTLS'],
  size: 65_536,
  onData(stream, session, done) {
    simpleParser(stream).then((mail) => {
      const urls = (mail.text ?? '').split(/\r?\n/).map((line) => URL.parse(line.trim()));
      const link = urls.find((url) => url?.origin === publicOrigin && url.pathname === '/verify-email' && /^[#][A-Za-z0-9_-]{43}$/.test(url.hash));
      if (!link || stream.sizeExceeded) throw new Error('Expected a local registration verification email.');
      messages.unshift({ recipient: session.envelope.rcptTo.map(({ address }) => address).join(', '), link: link.href });
      messages.splice(100);
    }).then(() => done(), () => done(new Error('Invalid local verification email.')));
  },
});

const inbox = createServer((request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  if (request.method !== 'GET' || request.url !== '/') {
    response.writeHead(404).end();
    return;
  }
  const items = messages.map(({ recipient, link }) => `<li>${escape(recipient)} — <a href="${escape(link)}">Verify email</a></li>`).join('');
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Registration test inbox</title><h1>Registration test inbox</h1>${items ? `<ul>${items}</ul>` : '<p>No verification emails yet. Reload after submitting a signup.</p>'}</html>`);
});

smtp.listen(Number(process.env.REGISTRATION_SMTP_PORT), host, () => {
  inbox.listen(Number(process.env.REGISTRATION_INBOX_PORT), host, () => process.send?.('ready'));
});
