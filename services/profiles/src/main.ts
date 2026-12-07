import {configureProfilesRpc} from './profiles-rpc.js';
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

  const host = process.env.HOST || 'localhost';
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  try {
    configureProfilesRpc(app);
    await app.listen(process.env.PORT ?? 3018, host);
    const uri = new URL(await app.getUrl());
    uri.hostname = host.includes(':') ? `[${host}]` : host;
    Logger.log(`Profiles listening at ${uri.origin}`, 'Bootstrap');
  } catch (error) {
    await app.close();
    throw error;
  }
}
await bootstrap();
