import { authorizationFixture } from '../../../authorization/test/fixture.mjs';
import { randomUUID } from 'node:crypto';
import { Controller, Get, Module, type INestApplication } from '@nestjs/common';
import { AuthenticatedActor } from '@roommate/service-runtime/nest-actor';
import { NestFactory } from '@nestjs/core';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import { loadResourcePolicy } from '../../../authorization/dist/policy.js';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import request from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { AccountSettingsController, EmailVerificationController } from '../account-settings/account-settings.controller.js';
import { AccountSettings } from '../account-settings/account-settings.js';
import { accountPolicy } from '../account-settings/account-policy.js';

let pdp: Awaited<ReturnType<typeof authorizationFixture>>;

let sign: ReturnType<Awaited<ReturnType<typeof authorizationFixture>>['signer']>;
const actor = randomUUID();
const serviceCredential = 'test-only-internal-credential-32-characters';
const verifyEmail = vi.fn();
let app: INestApplication;
let example: INestApplication;

@Controller('example-service')
class ExampleController {
  @Get()
  @RequireAccess('Identity', 'read')
  identity(@AuthenticatedActor() uuid: string) {
    return { uuid };
  }

  @Get('private')
  privateRoute() { return 'protected'; }

  @Get('health')
  @RequireAccess('Health', 'read')
  health() { return 'ready'; }
}

@Module({
  imports: [ActorAuthModule.forAudience('roommate:accounts')],
  controllers: [AccountSettingsController, EmailVerificationController],
  providers: [{ provide: AccountSettings, useValue: { verifyEmail } }],
})
class TestAccountsModule {}

const examplePolicy = loadResourcePolicy(`
apiVersion: roommate/v1
resource: Identity
version: default
rules:
  - actions: [read]
    roles: [user]
    effect: EFFECT_ALLOW
    condition:
      match:
        expr: caller.service == "gateway"
---
apiVersion: roommate/v1
resource: Health
version: default
rules:
  - actions: [read]
    roles: [service]
    effect: EFFECT_ALLOW
    condition:
      match:
        expr: caller.service == "gateway"
`, { Identity: ['read'], Health: ['read'] });

@Module({ imports: [ActorAuthModule.forAudience('roommate:example')], controllers: [ExampleController] })
class ExampleModule {}

beforeAll(async () => {
  vi.stubEnv('INTERNAL_SERVICE_TOKEN', serviceCredential);
  pdp = await authorizationFixture(['gateway', 'accounts', 'example'], (subject, request) => subject.audience === 'example' ? examplePolicy.allows(subject, request.resource, request.action) : undefined);
  for (const [key, value] of Object.entries(pdp.env('accounts'))) vi.stubEnv(key, value);
  sign = pdp.signer('gateway');
  app = await NestFactory.create(TestAccountsModule, { logger: false, abortOnError: false });
  await app.init();
  for (const [key, value] of Object.entries(pdp.env('example'))) vi.stubEnv(key, value);
  example = await NestFactory.create(ExampleModule, { logger: false, abortOnError: false });
  await example.init();
});
afterAll(async () => {
  await app?.close();
  await example?.close();
  await pdp?.close();
  vi.unstubAllEnvs();
});

it('derives both self-service identities exclusively from the signed subject', async () => {
  const grants = vi.spyOn(accountPolicy, 'grants');
  try {
    const result = await request(app.getHttpServer()).get('/internal/account-settings/permissions')
      .set('Authorization', 'Bearer ' + await sign.actor('accounts', actor))
      .set('x-actor-uuid', randomUUID()).set('x-account-uuid', randomUUID()).expect(200);
    expect(grants).toHaveBeenCalledWith({ actor: { actor, origin: 'gateway', caller: 'gateway', audience: 'accounts' }, target: actor });
    expect(result.body.permissions).toContain('emails.read');
  } finally { grants.mockRestore(); }
});

it('rejects legacy credentials and invalid bearer tokens before evaluating policy', async () => {
  const grants = vi.spyOn(accountPolicy, 'grants');
  try {
    for (const authorization of ['', 'Bearer invalid']) {
      await request(app.getHttpServer()).get('/internal/account-settings/permissions')
        .set('Authorization', authorization).set('x-internal-token', serviceCredential)
        .set('x-actor-uuid', actor).set('x-account-uuid', actor).expect(401);
    }
    expect(grants).not.toHaveBeenCalled();
  } finally { grants.mockRestore(); }
});

it('preserves the signed-out email verification request', async () => {
  await request(app.getHttpServer()).post('/internal/account-settings/emails/verify')
    .send({ token: 'email-link-proof' }).expect(401);
  expect(verifyEmail).not.toHaveBeenCalled();
  await request(app.getHttpServer()).post('/internal/account-settings/emails/verify')
    .set('x-internal-token', serviceCredential).send({ token: 'email-link-proof' }).expect(401);
  await request(app.getHttpServer()).post('/internal/account-settings/emails/verify')
    .auth(await sign.service('accounts'), { type: 'bearer' }).send({ token: 'email-link-proof' }).expect(204);
  expect(verifyEmail).toHaveBeenCalledWith('email-link-proof');
});

it('reuses the guard for another service and isolates both audiences', async () => {
  const http = request(example.getHttpServer());
  const exampleToken = 'Bearer ' + await sign.actor('example', actor);
  const accountsToken = 'Bearer ' + await sign.actor('accounts', actor);
  await http.get('/example-service').set('Authorization', exampleToken).expect(200, { uuid: actor });
  await http.get('/example-service').set('Authorization', accountsToken).expect(401);
  await request(app.getHttpServer()).get('/internal/account-settings/permissions').set('Authorization', exampleToken).expect(401);
});

it('protects unmarked handlers even when they do not request an actor parameter', async () => {
  const http = request(example.getHttpServer());
  await http.get('/example-service/private').expect(401);
  await http.get('/example-service/health').expect(401);
  await http.get('/example-service/health').auth(await sign.service('example'), { type: 'bearer' }).expect(200, 'ready');
  await http.get('/example-service/private')
    .set('Authorization', 'Bearer ' + await sign.actor('example', actor)).expect(403);
});
