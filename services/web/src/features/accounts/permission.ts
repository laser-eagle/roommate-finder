export class PermissionDeniedError extends Error {
  constructor() {
    super('You do not have permission to perform this action.')
    this.name = 'PermissionDeniedError'
  }
}

export function protect(permission: string) {
  return <Args extends unknown[], Result>(allowed: (permission: string) => boolean,
    run: (...args: Args) => Promise<Result>) => async (...args: Args): Promise<Result> => {
    if (!allowed(permission)) throw new PermissionDeniedError()
    const result = await run(...args)
    if (!allowed(permission)) throw new PermissionDeniedError()
    return result
  }
}
