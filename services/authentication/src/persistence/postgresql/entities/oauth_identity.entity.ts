import { EntitySchema } from 'typeorm';
import type { OAuthIdentity } from '../models/oauth_identity.js';

export default new EntitySchema<OAuthIdentity>({
  name: 'OAuthIdentity',
  tableName: 'oauth_identity',
  schema: 'auth',
  columns: {
    id: { type: 'integer', primary: true, generated: 'increment' },
    uuid: { type: 'uuid', generated: 'uuid', unique: true },
    principal_id: { type: 'integer' },
    registration_uuid: { type: 'uuid', unique: true },
    provider: { type: 'text' },
    subject: { type: 'text' },
    created_at: { type: 'timestamp with time zone', default: () => 'now()' },
  },
  checks: [
    { name: 'oauth_identity_provider_check', expression: "(provider = 'google'::text)" },
    { name: 'oauth_identity_subject_check', expression: '(length(subject) >= 1 AND length(subject) <= 255)' },
  ],
  uniques: [{ name: 'oauth_identity_provider_subject_key', columns: ['provider', 'subject'] }],
  foreignKeys: [{
    name: 'oauth_identity_principal_id_fkey', target: 'AuthPrincipal',
    columnNames: ['principal_id'], referencedColumnNames: ['id'],
  }],
});
