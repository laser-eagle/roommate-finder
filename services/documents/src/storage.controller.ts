import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import { RequestIdentity } from '@roommate/service-runtime/nest-actor';
import type { VerifiedContext } from '@roommate/service-runtime/request-context';
import { HttpStore, secret, required, StorageError } from '@roommate/storage';
import { DocumentsRepositories } from './persistence/database.module.js';

@Controller('internal/documents')
export class DocumentStorageController {
  constructor(
    private repos: DocumentsRepositories,
    @InjectDataSource('documents') private sql: DataSource,
  ) {}
  private store() {
    return new HttpStore(required(process.env, 'STORAGE_URL'), secret(process.env, 'STORAGE_SERVICE_TOKEN'));
  }
  @Put('assets/:id/versions/:version')
  @RequireAccess('DocumentBytes', 'upload')
  async upload(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseUUIDPipe) version: string,
    @RequestIdentity() actor: VerifiedContext,
    @Req() req: IncomingMessage,
  ) {
    if (!actor.actor) throw new ForbiddenException();
    const sequence = Number(req.headers['x-version-number'] ?? 1);
    if (
      !Number.isSafeInteger(sequence) ||
      sequence < 1 ||
      sequence > 2147483647 ||
      req.headers['content-type'] !== 'application/octet-stream'
    )
      throw new BadRequestException('Send octet-stream bytes and a positive version number');
    const owner = actor.actor;
    const asset = await this.repos.mongodb.file_asset.findById(id);
    if (asset && asset.owner_account_id_ref !== owner) throw new ForbiddenException();
    const existing = await this.repos.mongodb.file_version.findById(version);
    if (existing && (existing.file_id_ref !== id || Number(existing.version_number) !== sequence))
      throw new ConflictException();
    const mimeType = String(req.headers['x-file-type'] ?? 'application/octet-stream').slice(0, 200);
    const key = existing?.storage_key ?? owner + '_' + version;
    let info;
    try {
      info = await this.store().put(key, req);
    } catch (err) {
      if (err instanceof StorageError && err.status === 409) throw new ConflictException();
      throw new ServiceUnavailableException();
    }
    await this.sql.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock_shared(87342311)');
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [id]);
      await this.repos.mongodb.transaction(async (m) => {
        const current = await m.file_asset.findById(id);
        if (current && current.owner_account_id_ref !== owner) throw new ForbiddenException();
        const old = await m.file_version.findById(version);
        if (old) {
          if (
            old.file_id_ref !== id ||
            old.content_hash !== info.sha256 ||
            Number(old.version_number) !== sequence
          )
            throw new ConflictException();
          return;
        }
        if ((await m.file_version.findMany({ file_id_ref: id, version_number: sequence })).length)
          throw new ConflictException();
        const created = new Date();
        if (!current)
          await m.file_asset.insert({
            _id: id,
            owner_account_id_ref: owner,
            purpose: 'document',
            display_name: String(req.headers['x-file-name'] ?? id).slice(0, 250),
            status: 'pending',
            created_at: created,
            schema_version: 1,
          });
        await m.file_version.insert({
          _id: version,
          file_id_ref: id,
          version_number: sequence,
          storage_key: key,
          content_hash: info.sha256,
          size_bytes: info.size,
          mime_type: mimeType,
          upload_status: 'complete',
          created_at: created,
          schema_version: 1,
        });
      });
    });
    return { fileId: id, versionId: version, sha256: info.sha256, size: info.size };
  }
  @Get('bindings/:id/bytes')
  @RequireAccess('DocumentBytes', 'download')
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @RequestIdentity() actor: VerifiedContext,
    @Res() res: ServerResponse,
  ) {
    const key = await this.sql.transaction(async (tx) => {
      const [binding] = await tx.query(
        'SELECT * FROM documents.resource_binding WHERE binding_id=$1 AND owner_service=$2 AND revoked_at IS NULL',
        [id, actor.caller],
      );
      if (!binding) throw new NotFoundException();
      const version = await this.repos.mongodb.file_version.findById(binding.file_version_id_ref);
      const asset = version && (await this.repos.mongodb.file_asset.findById(version.file_id_ref));
      const scans =
        version &&
        (await this.repos.mongodb.file_scan.findMany(
          { file_version_id_ref: version._id },
          { limit: 1, order: { checked_at: 'DESC' } },
        ));
      const [grant] = await tx.query(
        "SELECT grant_id FROM documents.document_grant WHERE binding_id=$1 AND recipient_account_id_ref=$2 AND permission='read' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())",
        [id, actor.actor],
      );
      const allowed =
        asset?.status === 'ready' &&
        version?.upload_status === 'complete' &&
        scans?.[0]?.outcome === 'clean' &&
        (binding.visibility === 'public' || Boolean(grant));
      await tx.query(
        'INSERT INTO documents.file_access_event (access_event_id,binding_id,grant_id,actor_account_id_ref,action,outcome,occurred_at) VALUES ($1,$2,$3,$4,$5,$6,now())',
        [randomUUID(), id, grant?.grant_id ?? null, actor.actor, 'read', allowed ? 'authorized' : 'denied'],
      );
      return allowed ? version!.storage_key : null;
    });
    if (!key) throw new ForbiddenException();
    const stream = await this.store().get(key);
    res.setHeader('content-type', 'application/octet-stream');
    res.setHeader('cache-control', 'private, no-store');
    await pipeline(stream, res);
  }
}
