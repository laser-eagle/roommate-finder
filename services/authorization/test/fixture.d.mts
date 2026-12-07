import type { createContextSigner, VerifiedContext } from '@roommate/service-runtime/request-context';
export function authorizationFixture(names: string[],
  override?: (subject: VerifiedContext, request: {
    resource: string; action: string; target: Record<string, string | number | boolean | null>;
  }) => boolean | undefined | Promise<boolean>,
): Promise<{
  env(name: string): { AUTHORIZATION_URL: string; SERVICE_CONTEXT_PUBLIC_KEYS: string; SERVICE_CONTEXT_PRIVATE_KEY: string };
  signer(name: string): ReturnType<typeof createContextSigner>;
  close(): Promise<void>;
}>;
