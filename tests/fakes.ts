import { Page } from "../src/shared/application/pagination";
import { UserAccount } from "../src/modules/users/domain/user";
import { NewUser, ProfileChanges, UserProfile, UserStatus, UserSummary } from "../src/modules/users/domain/user";
import { UserRepository } from "../src/modules/users/domain/user.repository";

/** In-memory user repository: just enough behaviour for the auth tests. */
export class InMemoryUserRepository implements UserRepository {
  accounts: UserAccount[] = [];
  resetTokens = new Map<number, { hash: string; expiresAt: Date }>();
  logins: number[] = [];
  private nextId = 1;

  seed(partial: Partial<UserAccount> & { email: string; passwordHash: string }): UserAccount {
    const account: UserAccount = {
      id: this.nextId++,
      roleId: 2,
      status: "active",
      passwordChangedAt: null,
      ...partial,
    };
    this.accounts.push(account);
    return account;
  }

  async findAccountById(id: number) {
    return this.accounts.find((account) => account.id === id) ?? null;
  }
  async findAccountByEmail(email: string) {
    return this.accounts.find((account) => account.email === email) ?? null;
  }
  async findAccountByResetToken(tokenHash: string, now: Date) {
    for (const [id, token] of this.resetTokens) {
      if (token.hash === tokenHash && token.expiresAt > now) return this.findAccountById(id);
    }
    return null;
  }
  async create(user: NewUser) {
    return this.seed({ email: user.email, passwordHash: user.passwordHash, roleId: user.roleId });
  }
  async setResetToken(id: number, hash: string, expiresAt: Date) {
    this.resetTokens.set(id, { hash, expiresAt });
  }
  async updatePassword(id: number, passwordHash: string, changedAt: Date) {
    const account = this.accounts.find((candidate) => candidate.id === id)!;
    account.passwordHash = passwordHash;
    account.passwordChangedAt = changedAt;
    this.resetTokens.delete(id);
  }
  async recordLogin(id: number) {
    this.logins.push(id);
  }

  async findProfile(): Promise<UserProfile | null> {
    return null;
  }
  async list(): Promise<Page<UserSummary>> {
    return { items: [], total: 0, page: 1, limit: 20 };
  }
  async findSummary(): Promise<UserSummary | null> {
    return null;
  }
  async isEmailTaken(): Promise<boolean> {
    return false;
  }
  async updateProfile(_id: number, _changes: ProfileChanges): Promise<UserProfile> {
    throw new Error("not used");
  }
  async updateStatus(_id: number, _status: UserStatus): Promise<UserProfile> {
    throw new Error("not used");
  }
  async updateRole(_id: number, _roleId: number): Promise<UserProfile> {
    throw new Error("not used");
  }
  async updateOrderAlerts(_id: number, _enabled: boolean): Promise<UserProfile> {
    throw new Error("not used");
  }
  async countOpenDeliveries(): Promise<number> {
    return 0;
  }
}
