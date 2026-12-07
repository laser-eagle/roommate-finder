import { authorizationFixture } from '../../../authorization/test/fixture.mjs';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';

import { vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppController } from '../app.controller.js';
import { AppService } from '../app.service.js';

let pdp: Awaited<ReturnType<typeof authorizationFixture>>;

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    pdp = await authorizationFixture(['gateway', 'listings']);
    for (const [key, value] of Object.entries(pdp.env('listings'))) vi.stubEnv(key, value);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ActorAuthModule.forAudience('roommate:listings')],
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('rejects an unsigned GET /', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(401);
  });

  afterEach(async () => {
    await pdp?.close();
    vi.unstubAllEnvs();
    await app.close();
  });
});
