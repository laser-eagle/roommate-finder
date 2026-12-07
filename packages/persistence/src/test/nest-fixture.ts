import type { DataSource } from 'typeorm';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repository } from '../dev/workspace.js';
import type { Environment } from '../schema/types.js';

export async function openOwner(service:string, env:Environment, overrides:Map<string | Function, unknown> = new Map()) {
  const module = await import(pathToFileURL(join(repository, 'services', service, 'dist/persistence/database.module.js')).href);
  const builder = Test.createTestingModule({ imports:[module.DatabaseModule.register(env)] });
  for (const [token, value] of overrides) builder.overrideProvider(token).useValue(value);
  const application = await builder.compile();
  try {
    await application.init();
    const token=module[`${service.split('_').map(part => part[0].toUpperCase()+part.slice(1)).join('')}Repositories`];
    const handle=token ? application.get(token) : undefined;
    if (handle) Object.freeze(handle);
    return { handle, application, close:() => application.close(), source:() => application.get<DataSource>(getDataSourceToken(service)) };
  } catch (error) { await application.close().catch(() => {}); throw error; }
}
