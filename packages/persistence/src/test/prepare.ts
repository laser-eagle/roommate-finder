import { MongoMemoryServer } from 'mongodb-memory-server';
import { fileURLToPath } from 'node:url';

// Prepare the pinned binary outside individual test timeouts on a fresh checkout.
const server = await MongoMemoryServer.create({
  binary:{ version:'8.0.17', downloadDir:fileURLToPath(new URL('../../.cache/mongodb', import.meta.url)) },
  instance:{ ip:'127.0.0.1' },
});
await server.stop();
