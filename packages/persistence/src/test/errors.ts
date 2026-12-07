export function errorCode(error:unknown):unknown {
  return typeof error === 'object' && error && 'code' in error ? error.code : undefined;
}
