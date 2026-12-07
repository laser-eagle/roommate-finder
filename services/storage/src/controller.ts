import {
  All,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UseFilters,
  Catch,
  type ExceptionFilter,
  type ArgumentsHost,
} from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Coordinator } from './coordinator.js';
import { httpError, matchesSecret, serveObjects, StorageError } from '@roommate/storage';

@Catch(StorageError)
export class StorageFilter implements ExceptionFilter {
  catch(err: StorageError, host: ArgumentsHost) {
    httpError(host.switchToHttp().getResponse(), err);
  }
}
function token(req: IncomingMessage) {
  return req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
}
@Controller()
@UseFilters(StorageFilter)
export class StorageController {
  constructor(private core: Coordinator) {}
  private operator(req: IncomingMessage) {
    if (!matchesSecret(token(req), this.core.admin))
      throw new StorageError(403, 'Operator credential required');
  }
  @All(['objects', 'objects/:key', 'objects/:key/stat'])
  async objects(@Req() req: IncomingMessage, @Res() res: ServerResponse) {
    const run = () => serveObjects(this.core.store, this.core.token, req, res);
    try {
      if (['PUT', 'DELETE'].includes(req.method!)) await this.core.mutation(req.method!, run);
      else await run();
    } catch (err) {
      httpError(res, err);
    }
  }
  @Post('admin/invitations')
  invitation(@Req() req: IncomingMessage, @Body() body: { role: string; zone: string; capacity: number }) {
    this.operator(req);
    return { invitation: this.core.db.invite(body.role, body.zone, body.capacity) };
  }
  @Post('devices/enroll')
  async enroll(@Req() req: IncomingMessage, @Body() body: {
    invitation: string; publicKey: string; credential: string; zone: string; capacity: number;
  }) {
    const { db, garageJoinKey } = this.core;
    if (req.headers.authorization && (!garageJoinKey || !matchesSecret(token(req), garageJoinKey)))
      throw new StorageError(403, 'Garage join key rejected');
    if (req.headers.authorization && !this.core.garageJoinEnabled)
      throw new StorageError(503, 'Configure the WireGuard hub and Garage seed before connecting nodes');
    const d = req.headers.authorization
      ? db.joinGarage(body.publicKey, body.credential, body.zone, body.capacity)
      : db.enroll(body.invitation, body.publicKey, body.credential);
    const profile = this.core.network.profile(d);
    await this.core.network.configure(d);
    return profile;
  }
  @Post('devices/:id/heartbeat')
  heartbeat(
    @Req() req: IncomingMessage,
    @Param('id') id: string,
    @Body() body: { free: number; fault?: string; nodeId?: string },
  ) {
    const d = this.core.db.authenticate(id, token(req));
    this.core.db.heartbeat(d, body.free, body.fault, body.nodeId);
    return { phase: d.phase };
  }
  @Get('admin/status')
  async status(@Req() req: IncomingMessage) {
    this.operator(req);
    const c = this.core;
    return {
      primary: c.setting('primary') ?? 'STORAGE_',
      devices: c.db.list().map((d) => c.db.view(d)),
      cluster: c.env.STORAGE_GARAGE_ADMIN_URL
        ? await c.garage.health().catch(() => ({ status: 'unreachable' }))
        : null,
      lastBackup: c.setting('lastBackup') ?? null,
      lastDrill: c.setting('lastDrill') ?? null,
      backupError: c.setting('backupError') || null,
      backupEnabled: Boolean(c.backupId),
      backup: c.backupId || null,
      lastBackupTime: Number(c.setting('lastBackupTime')) || null,
      intervalHours: 24,
      retentionDays: 30,
      standalone: c.env.STORAGE_STANDALONE === 'true',
      backupOnPrimaryVolume: c.backupOnPrimaryVolume(),
      agentBundle: Boolean(c.env.STORAGE_AGENT_BUNDLE),
      nodeImageArchive: Boolean(c.nodeImageArchive),
      garageJoinEnabled: c.garageJoinEnabled,
      localJoinUrl: c.env.STORAGE_DEV_JOIN_URL || undefined,
    };
  }
  @Post('admin/devices/:id/retire')
  retire(@Req() req: IncomingMessage, @Param('id') id: string) {
    this.operator(req);
    this.core.retire(id);
    return { id };
  }
  @Post('admin/migrate')
  migrate(@Req() req: IncomingMessage) {
    this.operator(req);
    return this.core.migrate();
  }
  @Post('admin/backup')
  async backup(@Req() req: IncomingMessage) {
    this.operator(req);
    return { snapshot: await this.core.backup() };
  }
}
