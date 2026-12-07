import { existsSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

if (existsSync('.env')) process.loadEnvFile('.env');
const { AppModule } = await import('./app.module.js');
const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 0), process.env.HOST ?? 'localhost');
Logger.log(`authorization listening at ${await app.getUrl()}`, 'Bootstrap');
