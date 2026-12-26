import { FileStorage, UploadedFile } from "../../../shared/application/file-storage";
import { PasswordHasher } from "../../../shared/application/password-hasher";
import { Page, PageRequest } from "../../../shared/application/pagination";
import { AuthUser } from "../../../shared/domain/auth-user";
import { ConflictError, ForbiddenError, NotFoundError } from "../../../shared/domain/errors";
import { Role } from "../../../shared/domain/roles";
import { ProfileChanges, UserFilter, UserProfile, UserStatus, UserSummary } from "../domain/user";
import { UserRepository } from "../domain/user.repository";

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

  async updateStatus(requester: AuthUser, userId: number, status: UserStatus): Promise<UserProfile> {
    if (requester.id === userId) throw new ForbiddenError("You cannot change your own status");
    await this.getProfile(userId);
    return this.users.updateStatus(userId, status);
  }
}
