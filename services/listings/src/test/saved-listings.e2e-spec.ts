import { authorizationFixture } from '../../../authorization/test/fixture.mjs';
import { randomUUID } from 'node:crypto';
import { Module, type INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NestFactory } from '@nestjs/core';
import { ActorAuthModule } from '@roommate/service-runtime/actor-auth.module';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { SavedListingsController, SavedListings } from '../saved-listings.js';
import { SavedListingEntity } from '../persistence/postgresql/entities/saved_listing.entity.js';
import { AppController } from '../app.controller.js';
import { AppService } from '../app.service.js';

let pdp: Awaited<ReturnType<typeof authorizationFixture>>;

const existsBy = vi.fn();
@Module({
  imports: [ActorAuthModule.forAudience('roommate:listings')],
  controllers: [SavedListingsController, AppController],
  providers: [SavedListings, AppService, { provide: getRepositoryToken(SavedListingEntity, 'listings'), useValue: { existsBy } }],
})
class TestListingsModule {}

let sign: ReturnType<Awaited<ReturnType<typeof authorizationFixture>>['signer']>;
const account = randomUUID();
const listing = randomUUID();
const path = `/internal/accounts/${account}/saved-listings/${listing}`;
let app: INestApplication;

beforeAll(async () => {
  pdp = await authorizationFixture(['gateway', 'listings']);
  for (const [key, value] of Object.entries(pdp.env('listings'))) vi.stubEnv(key, value);
  sign = pdp.signer('gateway');
  app = await NestFactory.create(TestListingsModule, { logger: false, abortOnError: false });
  await app.init();
});
beforeEach(() => existsBy.mockReset());
afterAll(async () => {
  await app?.close();
  await pdp?.close();
  vi.unstubAllEnvs();
});

it('requires a signed gateway context for service health', async () => {
  await request(app.getHttpServer()).get('/').expect(401);
  await request(app.getHttpServer()).get('/').auth(await sign.actor('listings', account), { type: 'bearer' }).expect(403);
  await request(app.getHttpServer()).get('/').auth(await sign.service('listings'), { type: 'bearer' }).expect(200, 'Hello World!');
});
it('requires a token issued to Listings', async () => {
  await request(app.getHttpServer()).get(path).expect(401);
  const token = await sign.actor('accounts', account);
  await request(app.getHttpServer()).get(path).auth(token, { type: 'bearer' }).expect(401);
  await request(app.getHttpServer()).get(path).auth(await sign.service('listings'), { type: 'bearer' }).expect(403);
  expect(existsBy).not.toHaveBeenCalled();
});
it('denies access to another account before reading saved listings', async () => {
  const token = await sign.actor('listings', randomUUID());
  await request(app.getHttpServer()).get(path).auth(token, { type: 'bearer' }).expect(403);
  expect(existsBy).not.toHaveBeenCalled();
});
it.each([true, false])('returns the owner’s saved status (%s)', async saved => {
  existsBy.mockResolvedValue(saved);
  const token = await sign.actor('listings', account);
  await request(app.getHttpServer()).get(path).auth(token, { type: 'bearer' }).expect(200, { saved });
  expect(existsBy).toHaveBeenCalledExactlyOnceWith({ account_id_ref: account, listing_id_ref: listing });
});
