import { FileStorage, UploadedFile } from "../../../shared/application/file-storage";
import { assertCanAccessUser } from "../../../shared/application/access";
import { AuthUser } from "../../../shared/domain/auth-user";
import { ConflictError, ForbiddenError, NotFoundError } from "../../../shared/domain/errors";
import { ProfileChanges, UserProfile, UserStatus, UserSummary } from "../domain/user";
import { UserRepository } from "../domain/user.repository";

export type UpdateProfileInput = Omit<ProfileChanges, "avatarUrl">;

export class UserService {
  constructor(
    private readonly users: UserRepository,
    private readonly storage: FileStorage,
    private readonly avatarsBucket: string,
  ) {}

  list(): Promise<UserSummary[]> {
    return this.users.listSummaries();
  }

  async getProfile(requester: AuthUser, userId: number): Promise<UserProfile> {
    assertCanAccessUser(requester, userId);
    const profile = await this.users.findProfile(userId);
    if (!profile) throw new NotFoundError("User");
    return profile;
  }

  async updateProfile(
    requester: AuthUser,
    userId: number,
    input: UpdateProfileInput,
    avatar?: UploadedFile,
  ): Promise<UserProfile> {
    assertCanAccessUser(requester, userId);
    if (!(await this.users.findProfile(userId))) throw new NotFoundError("User");

    if (input.email && (await this.users.isEmailTaken(input.email, userId))) {
      throw new ConflictError("Email is already in use");
    }

    const avatarUrl = avatar ? await this.storage.upload(this.avatarsBucket, avatar) : undefined;
    return this.users.updateProfile(userId, { ...input, ...(avatarUrl ? { avatarUrl } : {}) });
  }

  async updateStatus(requester: AuthUser, userId: number, status: UserStatus): Promise<UserProfile> {
    if (requester.id === userId) throw new ForbiddenError("You cannot change your own status");
    if (!(await this.users.findProfile(userId))) throw new NotFoundError("User");
    return this.users.updateStatus(userId, status);
  }
}

