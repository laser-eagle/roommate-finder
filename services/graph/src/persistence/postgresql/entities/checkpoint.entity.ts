import { EntitySchema } from 'typeorm';

export default new EntitySchema({
  name: 'Checkpoint', tableName: 'checkpoint', schema: 'graph',
  columns: {
    stream: { type: 'text', primary: true }, token: { type: 'text', nullable: true },
    observed_at: { type: 'timestamptz', default: () => 'clock_timestamp()' },
    last_event_lag_ms: { type: 'bigint', nullable: true },
  },
});
