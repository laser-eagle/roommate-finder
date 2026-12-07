import { existsSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureGeoIpRpc } from './geoip-rpc.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
configureGeoIpRpc(app);
await app.listen(Number(process.env.PORT ?? 3023), process.env.HOST ?? 'localhost');
Logger.log(`geoip listening at ${await app.getUrl()}`, 'Bootstrap');
