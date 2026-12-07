import { generateKeyPairSync } from 'node:crypto';
import { createContextSigner, createContextVerifier } from '../../../../packages/service-runtime/dist/request-context.js';

export function serviceIdentities(names: string[]) {
  const keys = Object.fromEntries(names.map(service => [service, generateKeyPairSync('ec', { namedCurve: 'P-256' })]));
  const publicKeys = JSON.stringify(Object.fromEntries(Object.entries(keys).map(([name, keys]) => [
    name, keys.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  ])));
  const envFor = (service: string) => ({
    SERVICE_CONTEXT_PUBLIC_KEYS: publicKeys,
    SERVICE_CONTEXT_PRIVATE_KEY: keys[service].privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  });
  return {
    activate(service: string) { Object.assign(process.env, envFor(service)); },
    signer(service: string) { return createContextSigner(service, envFor(service)); },
    verifier(service: string) { return createContextVerifier(service, { SERVICE_CONTEXT_PUBLIC_KEYS: publicKeys }); },
  };
}
