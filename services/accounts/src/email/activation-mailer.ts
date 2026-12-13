import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { internalUrl } from '@roommate/service-runtime/node';
import nodemailer from 'nodemailer';

@Injectable()
export class ActivationMailer {
  async send(email: string, token: string, purpose: 'registration' | 'additional-email' | 'password-reset' = 'registration'): Promise<void> {
    try {
      const from = process.env.REGISTRATION_EMAIL_FROM;
      const smtp = new URL(process.env.REGISTRATION_SMTP_URL ?? '');
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(smtp.hostname);
      if (!from || !['smtp:', 'smtps:'].includes(smtp.protocol)) throw new Error('Invalid mail configuration.');
      const reset = purpose === 'password-reset';
      const link = new URL(reset ? '/reset-password' : '/verify-email', internalUrl(process.env.REGISTRATION_PUBLIC_ORIGIN, 'REGISTRATION_PUBLIC_ORIGIN'));
      if (purpose === 'additional-email') link.searchParams.set('purpose', purpose);
      link.hash = token;
      const transport = nodemailer.createTransport({
        host: smtp.hostname.replace(/^\[|\]$/g, ''),
        port: smtp.port ? Number(smtp.port) : smtp.protocol === 'smtps:' ? 465 : 587,
        secure: smtp.protocol === 'smtps:',
        requireTLS: !local && smtp.protocol === 'smtp:',
        connectionTimeout: 3500,
        greetingTimeout: 3500,
        socketTimeout: 5000,
        ...(smtp.username ? { auth: { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) } } : {}),
      });
      const instructions = {
        registration: 'Activate your Roommate Finder account by opening this link:',
        'additional-email': 'Verify the email address you added to your Roommate Finder account by opening this link:',
        'password-reset': 'Use this link within 30 minutes to choose a new Roommate Finder password.',
      };
      await transport.sendMail({
        from, to: [{ name: '', address: email }], subject: reset ? 'Reset your Roommate Finder password' : 'Verify your Roommate Finder email',
        text: `${instructions[purpose]}\n\n${link.href}\n\nIf you did not request this email, you can ignore it.`,
      });
    } catch {
      throw new ServiceUnavailableException('The verification email could not be sent. Try again.');
    }
  }
}
