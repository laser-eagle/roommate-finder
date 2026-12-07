import { Body, Controller, Get, Param, Post, Query, Req, Res, UseFilters } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { open } from 'node:fs/promises';
import { objectKey, matchesSecret, StorageError } from '@roommate/storage';
import { createContextSigner } from '@roommate/service-runtime/request-context';
import { Coordinator } from './coordinator.js';
import { StorageFilter } from './controller.js';
import type { Profiles } from './profiles.js';

@Controller()
@UseFilters(StorageFilter)
export class PanelController {
  constructor(private core: Coordinator) {}
  private admin(req: IncomingMessage) {
    if (!matchesSecret(String(req.headers.authorization || ''), 'Bearer ' + this.core.admin))
      throw new StorageError(403, 'Storage administration required');
  }
  private trustedPanel(req: IncomingMessage) {
    const expected = this.core.env.STORAGE_PANEL_TOKEN || '';
    return expected !== this.core.admin && expected !== this.core.token &&
      matchesSecret(String(req.headers['x-storage-panel'] || ''), expected);
  }
  @Get('admin/agent')
  async agent(@Req() req: IncomingMessage, @Res() res: ServerResponse) {
    this.admin(req);
    if (!this.core.env.STORAGE_AGENT_BUNDLE) throw new StorageError(404, 'Agent bundle has not been configured');
    const file = await open(this.core.env.STORAGE_AGENT_BUNDLE, 'r');
    res.setHeader('content-type', 'application/octet-stream');
    res.setHeader('content-disposition', 'attachment; filename="roommate-storage-agent.tgz"');
    await pipeline(file.createReadStream(), res);
  }
  @Get('admin/node-compose')
  async nodeCompose(@Req() req: IncomingMessage, @Res() res: ServerResponse) {
    this.admin(req);
    const file = await open(new URL(this.core.env.STORAGE_DEV_JOIN_URL ?
      '../state/development/node-compose.yaml' : '../agent/compose.yaml', import.meta.url));
    res.setHeader('content-type', 'application/yaml');
    res.setHeader('content-disposition', 'attachment; filename="compose.yaml"');
    await pipeline(file.createReadStream(), res);
  }
  @Post('admin/local-join-key')
  localJoinKey(@Req() req: IncomingMessage, @Res({ passthrough: true }) res: ServerResponse) {
    this.admin(req);
    if (!this.core.env.STORAGE_DEV_JOIN_URL || !this.core.garageJoinEnabled || !this.trustedPanel(req) ||
      req.headers['x-storage-device'] !== 'local') throw new StorageError(403, 'Open the local development panel');
    res.setHeader('cache-control', 'no-store');
    return { joinKey: this.core.garageJoinKey };
  }
  @Get('admin/node-image')
  async nodeImage(@Req() req: IncomingMessage, @Res() res: ServerResponse) {
    this.admin(req);
    const path = this.core.nodeImageArchive;
    if (!path) throw new StorageError(404, 'Configure the Garage node image archive');
    const file = await open(path);
    res.setHeader('content-length', (await file.stat()).size);
    res.setHeader('content-type', 'application/octet-stream');
    res.setHeader('content-disposition', 'attachment; filename="roommate-garage-node.tar"');
    await pipeline(file.createReadStream(), res);
  }
  @Get('admin/profiles')
  profiles(@Req() req: IncomingMessage) {
    this.admin(req);
    return { profiles: this.core.profiles.list(), destinations: this.core.profiles.approved(),
      primary: this.core.primary, backup: this.core.backupId || null };
  }
  @Post('admin/profiles')
  save(@Req() req: IncomingMessage, @Body() body: Parameters<Profiles['save']>[0]) {
    this.admin(req); return this.core.saveProfile(body);
  }
  @Post('admin/profiles/:id/test')
  test(@Req() req: IncomingMessage, @Param('id') id: string) {
    this.admin(req); return this.core.testStore(this.core.backend(id));
  }
  @Post('admin/profiles/:id/backup')
  select(@Req() req: IncomingMessage, @Param('id') id: string) {
    this.admin(req); return this.core.selectVault(id);
  }
  @Get('admin/points')
  points(@Req() req: IncomingMessage) { this.admin(req); return this.core.points(); }
  @Get('admin/jobs')
  jobs(@Req() req: IncomingMessage) { this.admin(req); return this.core.recentJobs(); }
  @Post('admin/jobs')
  start(@Req() req: IncomingMessage, @Body() b: { kind: string; source: string; destination: string; requestId?: string }) {
    this.admin(req); return this.core.startJob(b?.kind, b?.source, b?.destination, b?.requestId);
  }
  @Post('admin/unlock')
  unlock(@Req() req: IncomingMessage, @Body() b: { code: string }) {
    this.admin(req);
    if (!this.trustedPanel(req) || req.headers['x-storage-device'] !== 'local')
      throw new StorageError(403, 'Local panel access required');
    return this.core.operators.unlock(b?.code);
  }
  private operator(req: IncomingMessage, action: string, object: string) {
    this.admin(req);
    const device = String(req.headers['x-storage-device'] || '');
    const session = String(req.headers['x-storage-session'] || '');
    const trusted = this.trustedPanel(req);
    const actor = trusted && this.core.operators.identity(device, session);
    if (!actor) {
      const identity = trusted ? (/^vpn:\d+$/.test(device) ? device : 'local-unverified') : 'unverified-panel';
      this.core.operators.audit(identity, action, object, 'denied');
      throw new StorageError(403, 'Designated file operator access required');
    }
    return { actor, session };
  }
  @Post('internal/operator-ticket')
  consume(@Req() req: IncomingMessage, @Body() b: { ticket: string; action: string; object: string; allowed: boolean }) {
    if (!matchesSecret(String(req.headers.authorization || ''), 'Bearer ' + this.core.token))
      throw new StorageError(403, 'Documents credential required');
    return this.core.operators.consume(b?.ticket, b?.action, b?.object, b?.allowed);
  }
  private async documents(actor: string, session: string, action: string, object: string, path: string) {
    const ticket = this.core.operators.ticket(actor, session, action, object);
    const jwt = await createContextSigner('storage', this.core.env).service('documents');
    const url = new URL('/internal/documents/operator-files' + path, this.core.env.DOCUMENTS_URL || 'http://127.0.0.1:3011');
    const response = await fetch(url, { redirect: 'error', headers: { authorization: 'Bearer ' + jwt, 'x-storage-ticket': ticket } });
    if (!response.ok) {
      await response.body?.cancel();
      throw new StorageError([403,404].includes(response.status) ? response.status : 503,
        response.status === 403 ? 'Document access denied' : 'Document unavailable');
    }
    return response;
  }
  @Get('admin/files')
  async files(@Req() req: IncomingMessage, @Query('after') after = '', @Query('q') q = '') {
    if (typeof q !== 'string' || q.length > 120 || typeof after !== 'string') throw new StorageError(400, 'Invalid search');
    if (after) objectKey(after);
    const scope = JSON.stringify([after, q]);
    const { actor, session } = this.operator(req, 'list', scope);
    try {
      if (this.core.env.STORAGE_STANDALONE === 'true') {
        this.core.operators.audit(actor, 'list', scope, 'authorized');
        return this.core.catalog.page(after, q);
      }
      return await (await this.documents(actor, session, 'list', scope, '?' + new URLSearchParams({ after, q }))).json();
    } catch (err) { this.core.operators.audit(actor, 'list', scope, 'failed'); throw err; }
  }
  @Get('admin/files/:key')
  async download(@Req() req: IncomingMessage, @Param('key') key: string, @Res() res: ServerResponse) {
    objectKey(key);
    const { actor, session } = this.operator(req, 'download', key);
    try {
      let stream: Readable;
      let disposition = 'attachment; filename="' + key + '"';
      if (this.core.env.STORAGE_STANDALONE === 'true') {
        stream = await this.core.store.get(key);
        this.core.operators.audit(actor, 'download', key, 'authorized');
      } else {
        const response = await this.documents(actor, session, 'download', key, '/' + key + '/bytes');
        disposition = response.headers.get('content-disposition') || disposition;
        stream = Readable.fromWeb(response.body! as Parameters<typeof Readable.fromWeb>[0]);
      }
      res.setHeader('content-type', 'application/octet-stream');
      res.setHeader('content-disposition', disposition);
      res.setHeader('cache-control', 'private, no-store');
      await pipeline(stream, res);
      this.core.operators.audit(actor, 'download', key, 'completed');
    } catch (err) { this.core.operators.audit(actor, 'download', key, 'failed'); throw err; }
  }
}
