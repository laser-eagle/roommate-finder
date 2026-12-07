import { existsSync } from 'node:fs';
import { chmod, lstat, unlink } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
app.useBodyParser('json', { limit: '16kb', type: (req) => req.method === 'POST' });
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 3024), process.env.HOST ?? '127.0.0.1');
// Native Linux containers can reach the loopback coordinator through this private bind-mounted socket.
const socket = process.env.STORAGE_DEV_HUB_SOCKET;
if (socket) {
  const previous = await lstat(socket).catch(err => { if (err.code !== 'ENOENT') throw err; });
  if (previous) {
    if (!previous.isSocket()) throw new Error('Expected a Unix socket at the development relay path');
    await unlink(socket);
  }
  const handler = app.getHttpAdapter().getInstance();
  const relay = createServer((req, res) => {
    if (req.method !== 'POST' || !/^\/devices\/(enroll|[a-f0-9-]{36}\/heartbeat)$/.test(req.url ?? ''))
      return res.writeHead(404).end();
    handler(req, res);
  });
  relay.listen(socket);
  await once(relay, 'listening');
  await chmod(socket, 0o600);
  app.getHttpServer().once('close', () => relay.close());
}
Logger.log(`storage listening at ${await app.getUrl()}`, 'Bootstrap');
