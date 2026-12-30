import { FileStorage, UploadedFile } from "../../../shared/application/file-storage";
import { PasswordHasher } from "../../../shared/application/password-hasher";
import { Page, PageRequest } from "../../../shared/application/pagination";
import { AuthUser } from "../../../shared/domain/auth-user";
import { ConflictError, ForbiddenError, NotFoundError } from "../../../shared/domain/errors";
import { Role } from "../../../shared/domain/roles";
import { ProfileChanges, UserFilter, UserProfile, UserStatus, UserSummary } from "../domain/user";
import { UserRepository } from "../domain/user.repository";

const ROLE_IDS = { admin: Role.ADMIN, customer: Role.CUSTOMER, courier: Role.COURIER } as const;

export type UpdateProfileInput = Omit<ProfileChanges, "avatarUrl">;

export interface CreateStaffInput {
  role: "admin" | "courier";
  email: string;
  password: string;
  phone?: string;
  firstName: string;
  lastName: string;
}

export class UserService {
  constructor(
    private readonly users: UserRepository,
    private readonly storage: FileStorage,
    private readonly hasher: PasswordHasher,
    private readonly avatarsBucket: string,
  ) {}

  list(filter: UserFilter, page: PageRequest): Promise<Page<UserSummary>> {
    return this.users.list(filter, page);
  }

  async getSummary(userId: number): Promise<UserSummary> {
    const user = await this.users.findSummary(userId);
    if (!user) throw new NotFoundError("User");
    return user;
  }

  async getProfile(userId: number): Promise<UserProfile> {
    const profile = await this.users.findProfile(userId);
    if (!profile) throw new NotFoundError("User");
    return profile;
  }

  async updateProfile(userId: number, input: UpdateProfileInput, avatar?: UploadedFile): Promise<UserProfile> {
    await this.getProfile(userId);

    if (input.email && (await this.users.isEmailTaken(input.email, userId))) {
      throw new ConflictError("Email is already in use");
    }

    const avatarUrl = avatar ? await this.storage.upload(this.avatarsBucket, avatar) : undefined;
    return this.users.updateProfile(userId, { ...input, ...(avatarUrl ? { avatarUrl } : {}) });
  }

  /** Creates an admin or courier account, so nobody has to insert one into the database by hand. */
  /** The photo is optional: without one the web shows a generic picture for the role. */
  async createStaff(input: CreateStaffInput, avatar?: UploadedFile): Promise<UserProfile> {
    if (await this.users.findAccountByEmail(input.email)) throw new ConflictError("Email is already registered");

    const avatarUrl = avatar ? await this.storage.upload(this.avatarsBucket, avatar) : undefined;
    const account = await this.users.create({
      email: input.email,
      passwordHash: await this.hasher.hash(input.password),
      roleId: input.role === "admin" ? Role.ADMIN : Role.COURIER,
      firstName: input.firstName,
      lastName: input.lastName,
      address: "",
      phone: input.phone || null,
      ...(avatarUrl ? { avatarUrl } : {}),
    });
    return this.getProfile(account.id);
  }

  /**
   * Promotes or reassigns an account (customer, courier or admin), e.g. a person who signed in
   * with Google and now needs to be an admin. The role is read from the database on every
   * request, so it applies right away.
   */
  async updateRole(requester: AuthUser, userId: number, role: "admin" | "customer" | "courier"): Promise<UserProfile> {
    if (requester.id === userId) throw new ForbiddenError("You cannot change your own role");
    const profile = await this.getProfile(userId);
    const roleId = ROLE_IDS[role];
    if (profile.roleId === roleId) return profile;
    if (profile.roleId === Role.COURIER && (await this.users.countOpenDeliveries(userId)) > 0) {
      throw new ConflictError("This courier still has orders to deliver. Reassign them first");
    }
    return this.users.updateRole(userId, roleId);
  }

  /** Whether this admin gets an email for each new order. */
  async updateOrderAlerts(userId: number, enabled: boolean): Promise<UserProfile> {
    await this.getProfile(userId);
    return this.users.updateOrderAlerts(userId, enabled);
  }

  async updateStatus(requester: AuthUser, userId: number, status: UserStatus): Promise<UserProfile> {
    if (requester.id === userId) throw new ForbiddenError("You cannot change your own status");
    await this.getProfile(userId);
    return this.users.updateStatus(userId, status);
  }
}
