import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import entities from './entities/index.js';

export { entities };

export function createDataSourceOptions(url?: string): DataSourceOptions {
  return {
    type: 'postgres',
    // PostgreSQL provides gen_random_uuid(); runtime startup must not install extensions.
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    url,
    schema: 'accounts',
    entities,
    migrationsRun: false,
    synchronize: false,
    logging: false,
    invalidWhereValuesBehavior: { null: 'throw', undefined: 'throw' },
    extra: { max: 5, connectionTimeoutMillis: 5000, query_timeout: 35000 },
  };
}

export function createDataSource(url = process.env.POSTGRES_URL): DataSource {
  return new DataSource(createDataSourceOptions(url));
}
export default createDataSource();
