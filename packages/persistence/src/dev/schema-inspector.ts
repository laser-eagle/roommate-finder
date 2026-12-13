import { DataSource } from 'typeorm';
class SchemaInspector extends DataSource {
  async prepare():Promise<void> { await this.buildMetadatas(); }
}
export async function inspectDataSource(source:DataSource):Promise<DataSource> {
  const inspector = new SchemaInspector(source.options);
  await inspector.prepare();
  return inspector;
}
