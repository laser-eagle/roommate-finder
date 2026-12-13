import { Code, ConnectError, type Interceptor, type UnaryRequest } from '@connectrpc/connect';
import { createAuthorizedContextVerifier, requestDecision } from './decision-client.js';

type Binding = readonly [resource: string, action: string];
type Target = NonNullable<Parameters<typeof requestDecision>[3]>;
interface RpcAccess {
  serviceName: string;
  bindings: Readonly<Record<string, Binding>>;
  target?: (request: UnaryRequest) => Target | Promise<Target>;
  onAllowed?: (request: UnaryRequest, allows: (action: string) => Promise<boolean>) => Promise<void>;
}

export function rpcAccess(service: string, env: NodeJS.ProcessEnv, access: RpcAccess): Interceptor {
  const verify = createAuthorizedContextVerifier(service, env);
  return next => async request => {
    const method = request.method.localName;
    if (request.stream || request.service.typeName !== access.serviceName || !Object.hasOwn(access.bindings, method)) {
      throw new ConnectError('Unmapped operation.', Code.PermissionDenied);
    }
    let identity: Awaited<ReturnType<typeof verify>>;
    try { identity = await verify(request.header.get('authorization')); }
    catch { throw new ConnectError('Valid signed request context required.', Code.Unauthenticated); }
    const [resource, action] = access.bindings[method];
    const target = await access.target?.(request);
    const allows = async (permission: string) => {
      try { return await requestDecision(identity, resource, permission, target); }
      catch { throw new ConnectError('Authorization service unavailable.', Code.Unavailable); }
    };
    if (!await allows(action)) throw new ConnectError('Permission denied.', Code.PermissionDenied);
    await access.onAllowed?.(request, allows);
    return next(request);
  };
}
