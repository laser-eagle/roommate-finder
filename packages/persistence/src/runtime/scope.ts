export class RepositoryScope {
  private active = false;
  constructor(private readonly owner:string, private readonly parent?:() => void) {}
  readonly assert = ():void => {
    this.parent?.();
    if (!this.active) throw new Error(this.parent ? 'The repository transaction has ended.' : `${this.owner} repositories are closed.`);
  };
  activate():void { this.active = true; }
  close():void { this.active = false; }
  child():RepositoryScope {
    const scope = new RepositoryScope(this.owner, this.assert);
    scope.activate();
    return scope;
  }
}
