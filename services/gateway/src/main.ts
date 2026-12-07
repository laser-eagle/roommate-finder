import {internalUrl} from '@roommate/service-runtime/node';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const envFile = new URL('../.env', import.meta.url);
  if (existsSync(envFile)) {
    loadEnvFile(envFile);
  }

  internalUrl(process.env.ACCOUNTS_HTTP_URL,'ACCOUNTS_HTTP_URL');
  const host = process.env.HOST || 'localhost';
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000, host);
  const uri = new URL(await app.getUrl());
  uri.hostname = host.includes(':') ? `[${host}]` : host;
  Logger.log(`Gateway listening at ${uri.origin}`, 'Bootstrap');
}
await bootstrap();
