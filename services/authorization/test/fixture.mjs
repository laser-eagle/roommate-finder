import { generateKeyPairSync } from 'node:crypto';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createContextSigner } from '@roommate/service-runtime/request-context';
import { AppModule, DecisionsController, DECIDE } from '../dist/app.module.js';
import { checkAccess } from '../dist/decisions.js';

export async function authorizationFixture(names, override) {
  const pairs = new Map(names.map(name => [name, generateKeyPairSync('ec', { namedCurve: 'P-256' })]));
  const registry = JSON.stringify(Object.fromEntries([...pairs].map(([name, pair]) => [
    name, pair.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  ])));
  let root = AppModule;
  if (override) {
    class FixtureModule {}
    Module({ controllers: [DecisionsController], providers: [{
      provide: DECIDE, useValue: (subject, request) => override(subject, request) ?? checkAccess(subject, request),
    }] })(FixtureModule);
    root = FixtureModule;
  }
  const previous = process.env.SERVICE_CONTEXT_PUBLIC_KEYS;
  let app;
  try {
    process.env.SERVICE_CONTEXT_PUBLIC_KEYS = registry;
    app = await NestFactory.create(root, { logger: false, abortOnError: false });
  } finally {
    if (previous === undefined) delete process.env.SERVICE_CONTEXT_PUBLIC_KEYS;
    else process.env.SERVICE_CONTEXT_PUBLIC_KEYS = previous;
  }
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  const env = name => ({
    AUTHORIZATION_URL: url, SERVICE_CONTEXT_PUBLIC_KEYS: registry,
    SERVICE_CONTEXT_PRIVATE_KEY: pairs.get(name).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  });
  return { env, signer: name => createContextSigner(name, env(name)), close: () => app.close() };
}
