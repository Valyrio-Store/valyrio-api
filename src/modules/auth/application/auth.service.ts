import { createHash, randomBytes } from "node:crypto";
import { AuthUser } from "../../../shared/domain/auth-user";
import { ConflictError, UnauthorizedError, ValidationError } from "../../../shared/domain/errors";
import { Role } from "../../../shared/domain/roles";
import { CustomerNotifier, noNotifications } from "../../notifications/domain/customer-notifier";
import { UserAccount } from "../../users/domain/user";
import { UserRepository } from "../../users/domain/user.repository";
import {
  CartProvisioner,
  GoogleTokenVerifier,
  PasswordHasher,
  PasswordResetMailer,
  TokenService,
} from "./ports";

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  address: string;
  phone: string;
  password: string;
}

export interface Session {
  token: string;
  userId: number;
  roleId: number;
  cartId: number;
}

const hashResetToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly google: GoogleTokenVerifier,
    private readonly mailer: PasswordResetMailer,
    private readonly carts: CartProvisioner,
    private readonly now: () => Date = () => new Date(),
    private readonly notifier: CustomerNotifier = noNotifications,
  ) {}

  async register(input: RegisterInput): Promise<Session> {
    if (await this.users.findAccountByEmail(input.email)) {
      throw new ConflictError("Email is already registered");
    }
    const user = await this.users.create({
      email: input.email,
      passwordHash: await this.hasher.hash(input.password),
      roleId: Role.CUSTOMER,
      firstName: input.firstName,
      lastName: input.lastName,
      address: input.address,
      phone: input.phone,
    });
    void this.notifier.welcome(user.id);
    return this.startSession(user);
  }

  async login(email: string, password: string): Promise<Session> {
    const user = await this.users.findAccountByEmail(email);
    // Same error for unknown email, wrong password or inactive user: avoids account enumeration.
    const valid = user && user.status === "active" && (await this.hasher.compare(password, user.passwordHash));
    if (!user || !valid) throw new UnauthorizedError("Invalid email or password");
    return this.startSession(user);
  }

  async loginWithGoogle(idToken: string): Promise<Session> {
    let identity;
    try {
      identity = await this.google.verify(idToken);
    } catch {
      throw new UnauthorizedError("Invalid Google token");
    }

    let user = await this.users.findAccountByEmail(identity.email);
    if (user && user.status !== "active") throw new UnauthorizedError("Invalid email or password");

    if (!user) {
      user = await this.users.create({
        email: identity.email,
        // Google accounts never log in with a password: store an unguessable hash.
        passwordHash: await this.hasher.hash(randomBytes(32).toString("hex")),
        roleId: Role.CUSTOMER,
        firstName: identity.firstName ?? "",
        lastName: identity.lastName ?? "",
        address: "",
        avatarUrl: identity.pictureUrl ?? null,
      });
      void this.notifier.welcome(user.id);
    }
    return this.startSession(user);
  }

  /** Always succeeds so callers cannot learn which emails are registered. */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findAccountByEmail(email);
    if (!user || user.status !== "active") return;

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(this.now().getTime() + RESET_TOKEN_TTL_MS);
    await this.users.setResetToken(user.id, hashResetToken(token), expiresAt);
    // The mail goes out in the background: a slow or blocked SMTP host must not hang the request, and the
    // response time must not reveal whether the address exists. A failure is logged, never shown to the caller.
    void this.mailer.sendResetLink(user.email, token).catch((error: unknown) => {
      console.error("[auth] could not send the password reset email:", error instanceof Error ? error.message : error);
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const user = await this.users.findAccountByResetToken(hashResetToken(token), this.now());
    if (!user) throw new ValidationError("Reset token is invalid or expired");
    await this.users.updatePassword(user.id, await this.hasher.hash(newPassword), this.now());
  }

  /** Resolves an access token to the user it belongs to. */
  async authenticate(token: string): Promise<AuthUser> {
    let payload;
    try {
      payload = this.tokens.verify(token);
    } catch {
      throw new UnauthorizedError("Invalid or expired token");
    }

    const user = await this.users.findAccountById(payload.userId);
    if (!user || user.status !== "active") throw new UnauthorizedError("Invalid or expired token");

    // Tokens issued before the last password change are revoked. JWT `iat` has
    // second precision, so compare at that precision too.
    const changedAtSeconds = Math.floor((user.passwordChangedAt?.getTime() ?? 0) / 1000);
    if (changedAtSeconds * 1000 > payload.issuedAt) throw new UnauthorizedError("Password changed, please log in again");

    return { id: user.id, roleId: user.roleId };
  }

  private async startSession(user: UserAccount): Promise<Session> {
    const cartId = await this.carts.ensureCart(user.id);
    await this.users.recordLogin(user.id, this.now());
    return {
      token: this.tokens.sign({ userId: user.id, roleId: user.roleId }),
      userId: user.id,
      roleId: user.roleId,
      cartId,
    };
  }
}
