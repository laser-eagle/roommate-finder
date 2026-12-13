import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import { channel } from 'node:diagnostics_channel';

const activeRequest = new AsyncLocalStorage<string>();
const traceEvents = channel('roommate.request.trace');

export function newTraceId(): string {
  return randomBytes(16).toString('hex');
}

export function withRequestTrace<T>(traceId: string, work: () => T): T {
  return activeRequest.run(traceId, work);
}

export function currentTraceId(): string {
  return activeRequest.getStore() ?? newTraceId();
}

export function logTrace(traceId: string, service: string, event: string, fields: Record<string, string | number | null>) {
  const entry = { timestamp: new Date().toISOString(), traceId, service, event, ...fields };
  console.log(JSON.stringify(entry));
  if (traceEvents.hasSubscribers) traceEvents.publish(entry);
}
