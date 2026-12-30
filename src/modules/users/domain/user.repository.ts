import { Page, PageRequest } from "../../../shared/application/pagination";
import { NewUser, ProfileChanges, UserAccount, UserFilter, UserProfile, UserStatus, UserSummary } from "./user";

export interface UserRepository {
  findAccountById(id: number): Promise<UserAccount | null>;
  findAccountByEmail(email: string): Promise<UserAccount | null>;
  findAccountByResetToken(tokenHash: string, now: Date): Promise<UserAccount | null>;
  create(user: NewUser): Promise<UserAccount>;
  setResetToken(id: number, tokenHash: string, expiresAt: Date): Promise<void>;
  updatePassword(id: number, passwordHash: string, changedAt: Date): Promise<void>;
  recordLogin(id: number, at: Date): Promise<void>;

  findProfile(id: number): Promise<UserProfile | null>;
  list(filter: UserFilter, page: PageRequest): Promise<Page<UserSummary>>;
  findSummary(id: number): Promise<UserSummary | null>;
  isEmailTaken(email: string, exceptUserId?: number): Promise<boolean>;
  updateProfile(id: number, changes: ProfileChanges): Promise<UserProfile>;
  updateStatus(id: number, status: UserStatus): Promise<UserProfile>;
  updateRole(id: number, roleId: number): Promise<UserProfile>;
  updateOrderAlerts(id: number, enabled: boolean): Promise<UserProfile>;
  /** Orders assigned to this courier that are not delivered or cancelled yet. */
  countOpenDeliveries(courierId: number): Promise<number>;
}
