import { runSchemaCli } from '@roommate/persistence/schema';
await runSchemaCli(new URL('./', import.meta.url), 'authentication');
