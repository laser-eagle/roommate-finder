import { EntitySchema } from 'typeorm';

export default new EntitySchema({
  name: 'Work', tableName: 'work', schema: 'graph',
  columns: {
    kind: { type: 'text', primary: true }, id: { type: 'uuid', primary: true },
    revision: { type: 'bigint', default: 1 }, pending: { type: 'boolean', default: true },
    missing_endpoint: { type: 'boolean', default: false },
    queued_at: { type: 'timestamptz', default: () => 'clock_timestamp()' },
    available_at: { type: 'timestamptz', default: () => 'clock_timestamp()' },
    from_key: { type: 'text', nullable: true }, to_key: { type: 'text', nullable: true },
  },
  indices: [
    { name: 'graph_work_ready', columns: ['available_at'], where: '"pending"' },
    { name: 'graph_work_from', columns: ['from_key'] }, { name: 'graph_work_to', columns: ['to_key'] },
  ],
});
