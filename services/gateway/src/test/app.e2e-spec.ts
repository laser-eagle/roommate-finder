import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../app.module.js';
import { generateKeyPairSync } from 'node:crypto';
import { vi } from 'vitest';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    vi.stubEnv('SERVICE_CONTEXT_PRIVATE_KEY', privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('returns an uncached unknown location to a direct loopback client', async () => {
    await request(app.getHttpServer()).get('/geoip?ip=8.8.8.8')
      .expect('Cache-Control', 'private, no-store')
      .expect(200, { location: null });
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await app.close();
  });
});
