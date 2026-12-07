import { addAccountEmail, listAccountEmails, makePrimaryEmail, updateName, type AccountEmail } from './account-settings.ts'
import { accountOperations, guarded } from './generated-account-operations.ts'

export interface AccountIdentity {
  accountUuid: string
  email: string
  emailVerified: boolean
  fullName: string | null
  permissions: readonly string[]
}

type Allows = (permission: string) => boolean

export interface PersonalProfileOperations {
  setFullName(fullName: string): Promise<void>
}

export interface AccountEmailOperations {
  load(): Promise<AccountEmail[]>
  add(email: string): Promise<void>
  makePrimary(emailUuid: string): Promise<void>
}

export class PersonalProfile implements PersonalProfileOperations {
  fullName: string | null
  readonly setFullName: (fullName: string) => Promise<void>

  constructor(fullName: string | null, allows: Allows) {
    this.fullName = fullName
    const save = guarded.setFullName(allows, updateName)
    this.setFullName = async value => {
      this.fullName = await save(value)
    }
  }
}

export class AccountEmails implements AccountEmailOperations {
  private snapshot: { items?: AccountEmail[]; refreshFailed?: boolean } = {}
  private request?: AbortController
  private pending?: Promise<AccountEmail[]>
  private listeners = new Set<() => void>()
  readonly add: AccountEmailOperations['add']
  readonly makePrimary: AccountEmailOperations['makePrimary']
  readonly load: () => Promise<AccountEmail[]>
  getSnapshot = () => this.snapshot
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  constructor(allows: Allows) {
    const change = async (write: Promise<void>) => {
      await write
      this.invalidate()
      if (allows(accountOperations.loadEmails.permission)) {
        // A failed refresh is recorded in the snapshot. Retrying it must only read.
        await this.load().catch(() => {})
      }
    }
    this.add = guarded.addEmail(allows, email => change(addAccountEmail(email)))
    this.makePrimary = guarded.makePrimaryEmail(allows, uuid => change(makePrimaryEmail(uuid)))
    this.load = guarded.loadEmails(allows, async () => {
      if (this.snapshot.items) return this.snapshot.items
      if (this.pending) return this.pending
      const controller = new AbortController()
      this.request = controller
      this.pending = listAccountEmails(controller.signal).then(items => {
        controller.signal.throwIfAborted()
        this.snapshot = { items }
        this.notify()
        return items
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) {
          this.snapshot = { refreshFailed: true }
          this.notify()
        }
        throw error
      }).finally(() => {
        if (this.request === controller) {
          this.pending = undefined
          this.request = undefined
        }
      })
      return this.pending
    })
  }

  invalidate() {
    this.request?.abort()
    this.request = undefined
    this.pending = undefined
    this.snapshot = {}
    this.notify()
  }

  private notify() {
    for (const listener of this.listeners) listener()
  }
}

export class Account {
  readonly accountUuid: string
  email: string
  emailVerified: boolean
  readonly profile: PersonalProfile
  readonly emails: AccountEmails
  private permissions: Set<string>

  constructor(identity: AccountIdentity) {
    this.accountUuid = identity.accountUuid
    this.email = identity.email
    this.emailVerified = identity.emailVerified
    this.permissions = new Set(identity.permissions)
    const allows = (permission: string) => this.permissions.has(permission)
    this.profile = new PersonalProfile(identity.fullName, allows)
    this.emails = new AccountEmails(allows)
  }

  updateSession(identity: AccountIdentity) {
    if (identity.accountUuid !== this.accountUuid) throw new Error('Account identity changed.')
    const readPermission = accountOperations.loadEmails.permission
    const couldRead = this.permissions.has(readPermission)
    this.permissions = new Set(identity.permissions)
    this.email = identity.email
    this.emailVerified = identity.emailVerified
    this.profile.fullName = identity.fullName
    if (couldRead !== this.permissions.has(readPermission)) this.emails.invalidate()
  }

  dispose() {
    this.permissions.clear()
    this.emails.invalidate()
  }
}
