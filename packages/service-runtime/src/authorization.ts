export interface OperationContext<Actor, Target> {
  readonly actor: Actor
  readonly target: Target
}

/** Use the same service policy for grant discovery and operation dispatch. */
export class OperationPolicy<Id extends string, Actor, Target> {
  constructor(
    private readonly operations: Record<Id, { readonly permission: string }>,
    private readonly evaluate: (context: OperationContext<Actor, Target>) => (permission: string) => Promise<boolean>,
    private readonly denied: () => Error,
  ) {}

  async grants(context: OperationContext<Actor, Target>): Promise<string[]> {
    const allows = this.evaluate(context)
    const permissions = [...new Set((Object.keys(this.operations) as Id[]).map(id => this.operations[id].permission))]
    const results = await Promise.all(permissions.map(permission => allows(permission)))
    return permissions.filter((_, index) => results[index])
  }

  bind<Args extends unknown[], Result>(id: Id, handle: (target: Target, ...args: Args) => Promise<Result>) {
    const { permission } = this.operations[id]
    return async (context: OperationContext<Actor, Target>, ...args: Args): Promise<Result> => {
      if (!await this.evaluate(context)(permission)) throw this.denied()
      return handle(context.target, ...args)
    }
  }
}
