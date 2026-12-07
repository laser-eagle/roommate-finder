import { configureAuthenticationRpc } from './authentication-rpc.js';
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
    configureAuthenticationRpc(app);
    await app.listen(process.env.PORT ?? 3001, host);
    const uri = new URL(await app.getUrl());
    uri.hostname = host.includes(':') ? `[${host}]` : host;
    Logger.log(`Authentication listening at ${uri.origin}`, 'Bootstrap');
  } catch (error) {
    await app.close();
    throw error;
  }
}
await bootstrap();
