import { S3Client } from '@aws-sdk/client-s3';
import { FileStore } from './filesystem.js';
import { HttpStore } from './http.js';
import { required, secret, type ObjectStore } from './object-store.js';
import { S3Store } from './s3.js';
export * from './object-store.js';
export * from './filesystem.js';
export * from './s3.js';
export * from './http.js';

export function createStore(env: NodeJS.ProcessEnv, prefix = 'STORAGE_'): ObjectStore {
  const get = (key: string) => required(env, prefix + key);
  switch (get('BACKEND')) {
    case 'filesystem':
      return new FileStore(get('ROOT'));
    case 'http':
      return new HttpStore(get('ENDPOINT'), secret(env, prefix + 'TOKEN'));
    case 's3': {
      const accessKeyId = env[prefix + 'ACCESS_KEY_ID'];
      const client = new S3Client({
        region: env[prefix + 'REGION'] ?? 'us-east-1',
        endpoint: env[prefix + 'ENDPOINT'],
        forcePathStyle: Boolean(env[prefix + 'ENDPOINT']),
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        credentials: accessKeyId
          ? {
              accessKeyId,
              secretAccessKey: get('SECRET_ACCESS_KEY'),
              sessionToken: env[prefix + 'SESSION_TOKEN'],
            }
          : undefined,
      });
      return new S3Store(client, get('BUCKET'), env[prefix + 'PREFIX']);
    }
    default:
      throw new Error('Unsupported storage backend');
  }
}
