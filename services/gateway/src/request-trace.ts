import type { NextFunction, Request, Response } from 'express';
import { logTrace, newTraceId, withRequestTrace } from '@roommate/service-runtime/request-trace';

export function traceGatewayRequest(request: Request, response: Response, next: NextFunction) {
  const traceId = newTraceId();
  const started = performance.now();
  response.setHeader('X-Trace-Id', traceId);
  response.once('close', () => {
    // Express route templates omit concrete identifiers and query strings.
    const route = request.route?.path;
    logTrace(traceId, 'gateway', 'http.request.completed', {
      method: request.method, route: typeof route === 'string' ? route : null,
      status: response.writableFinished ? response.statusCode : null,
      outcome: response.writableFinished ? 'completed' : 'aborted',
      durationMs: Math.round(performance.now() - started),
    });
  });
  withRequestTrace(traceId, next);
}
