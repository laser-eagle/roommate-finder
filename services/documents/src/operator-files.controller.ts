import { Controller, ForbiddenException, Get, Headers, Inject, Param, Query, Res, ServiceUnavailableException } from '@nestjs/common';
import { getMongoClientToken } from '@roommate/persistence';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import { HttpStore, objectKey, required, secret } from '@roommate/storage';
import type { MongoClient, Document } from 'mongodb';
import type { ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';

@Controller('internal/documents/operator-files')
export class OperatorFilesController {
  constructor(@Inject(getMongoClientToken('documents')) private client: MongoClient) {}
  // A signed service context alone is insufficient. Redeeming a one-use ticket checks
  // the operator grant and session again and commits the audit before any data is returned.
  private async authorize(ticket: string, action: string, object: string, allowed: boolean) {
    if (typeof ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(ticket)) throw new ForbiddenException();
    const url = new URL('/internal/operator-ticket', required(process.env, 'STORAGE_URL'));
    const response = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { authorization: 'Bearer ' + secret(process.env, 'STORAGE_SERVICE_TOKEN'), 'content-type': 'application/json' },
      body: JSON.stringify({ ticket, action, object, allowed }) });
    if (!response.ok) throw new ServiceUnavailableException();
    if ((await response.json()).authorized !== true || !allowed) throw new ForbiddenException();
  }
  private async rows(match: Document, query: string, limit: number) {
    const stages: Document[] = [
      { $match: match }, { $sort: { storage_key: 1 } },
      ...(!query ? [{ $limit: limit }] : []),
      { $lookup: { from: 'file_asset', localField: 'file_id_ref', foreignField: '_id', as: 'asset' } },
      { $set: { asset: { $first: '$asset' } } },
    ];
    if (query) stages.push({ $match: { $expr: { $or: ['$storage_key', '$asset.display_name'].map(field =>
      ({ $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: [field, ''] } }, { $literal: query.toLowerCase() }] }, 0] })) } } }, { $limit: limit });
    stages.push(
      { $lookup: { from: 'file_scan', localField: '_id', foreignField: 'file_version_id_ref',
        pipeline: [{ $sort: { checked_at: -1, _id: -1 } }, { $limit: 1 }], as: 'scan' } },
      { $project: { _id: 0, key: '$storage_key', name: '$asset.display_name', version: '$version_number',
        size: '$size_bytes', sha256: '$content_hash', asset: '$asset.status', upload: '$upload_status',
        scan: { $ifNull: [{ $first: '$scan.outcome' }, 'pending'] } } });
    const rows = await this.client.db('roommate_documents').collection('file_version')
      .aggregate(stages, { maxTimeMS: 15000 }).toArray();
    return rows.map(r => ({ key: String(r.key), name: r.name, version: Number(r.version), size: Number(r.size),
      sha256: r.sha256, scan: r.scan, eligible: r.asset === 'ready' && r.upload === 'complete' && r.scan === 'clean' }));
  }
  @Get()
  @RequireAccess('DocumentBytes', 'operatorList')
  async list(@Headers('x-storage-ticket') ticket: string, @Query('after') after = '', @Query('q') q = '') {
    if (typeof q !== 'string' || q.length > 120 || typeof after !== 'string') throw new ForbiddenException();
    await this.authorize(ticket, 'list', JSON.stringify([after, q]), true);
    const files = await this.rows(after ? { storage_key: { $gt: objectKey(after) } } : {}, q, 51);
    const more = files.length > 50;
    if (more) files.pop();
    return { files, next: more ? files[49].key : null, state: 'ready' };
  }
  @Get(':key/bytes')
  @RequireAccess('DocumentBytes', 'operatorDownload')
  async download(@Headers('x-storage-ticket') ticket: string, @Param('key') key: string, @Res() res: ServerResponse) {
    const [file] = await this.rows({ storage_key: objectKey(key) }, '', 1);
    await this.authorize(ticket, 'download', key, file?.eligible === true);
    const store = new HttpStore(required(process.env, 'STORAGE_URL'), secret(process.env, 'STORAGE_SERVICE_TOKEN'));
    const stream = await store.get(key);
    res.setHeader('content-type', 'application/octet-stream');
    res.setHeader('cache-control', 'private, no-store');
    res.setHeader('content-disposition', "attachment; filename*=UTF-8''" +
      encodeURIComponent(String(file.name || key).replace(/[\x00-\x1f\x7f/\\]/g, '_')).replace(/'/g, '%27'));
    await pipeline(stream, res);
  }
}
