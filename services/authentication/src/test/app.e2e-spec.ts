import { authorizationFixture } from '../../../authorization/test/fixture.mjs';

import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppController } from '../app.controller.js';
import { AppService } from '../app.service.js';

let pdp: Awaited<ReturnType<typeof authorizationFixture>>;

describe('Authentication service HTTP access', () => {
  let app: INestApplication;
  let gateway: ReturnType<Awaited<ReturnType<typeof authorizationFixture>>['signer']>;

  beforeAll(async () => {
    pdp = await authorizationFixture(['gateway', 'authentication']);
    for (const [key, value] of Object.entries(pdp.env('authentication'))) vi.stubEnv(key, value);
    gateway = pdp.signer('gateway');
    const module = await Test.createTestingModule({
      imports: [ActorAuthModule.forAudience('roommate:authentication')],
      controllers: [AppController], providers: [AppService],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await pdp?.close();
    vi.unstubAllEnvs();
  });

  it('requires signed Gateway service context on the root endpoint', async () => {
    const http = request(app.getHttpServer());
    await http.get('/').expect(401);
    const response = await http.get('/').set('authorization', 'Bearer ' + await gateway.service('authentication')).expect(200);
    expect(response.text).toBe('Hello World!');
  });
});
