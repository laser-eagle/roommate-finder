import type { DataSource } from 'typeorm';

export async function verifyPostgres(source:DataSource, service:string) {
  if (source.options.type !== 'postgres' || source.options.schema !== service || source.options.synchronize || source.options.migrationsRun) throw new Error('Unsafe runtime DataSource configuration.');
  if (!source.entityMetadatas.length) throw new Error('The runtime DataSource has no entities.');
  for (const metadata of source.entityMetadatas) {
    if (metadata.schema !== service || metadata.tableName.startsWith('_') || metadata.tableName === 'transaction' ||
        metadata.foreignKeys.some(key => key.referencedEntityMetadata.schema !== service)) throw new Error('A PostgreSQL repository crosses service ownership.');
    // Check mapped columns without reading domain records.
    await source.getRepository(metadata.target).createQueryBuilder('record').where('1 = 0').getRawMany();
  }
}
