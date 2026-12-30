import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthService } from "../src/modules/auth/application/auth.service";
import { PasswordHasher, TokenService } from "../src/modules/auth/application/ports";
import { ConflictError, UnauthorizedError, ValidationError } from "../src/shared/domain/errors";
import { InMemoryUserRepository } from "./fakes";

const hasher: PasswordHasher = {
  hash: async (plain) => `hashed:${plain}`,
  compare: async (plain, hash) => hash === `hashed:${plain}`,
};

const tokens: TokenService = {
  sign: ({ userId }) => `token-${userId}`,
  verify: (token) => {
    if (!token.startsWith("token-")) throw new Error("bad token");
    return { userId: Number(token.slice(6)), roleId: 2, issuedAt: 1_000_000 };
  },
};

describe("AuthService", () => {
  let users: InMemoryUserRepository;
  let sentLinks: { to: string; token: string }[];
  let now: Date;
  let auth: AuthService;

  beforeEach(() => {
    users = new InMemoryUserRepository();
    sentLinks = [];
    now = new Date("2026-12-12T12:00:00Z");
    auth = new AuthService(
      users,
      hasher,
      tokens,
      { verify: async () => ({ email: "g@example.com", firstName: "G" }) },
      { sendResetLink: async (to, token) => void sentLinks.push({ to, token }) },
      { ensureCart: async (userId) => userId * 100 },
      () => now,
    );
  });

  it("registers a customer and starts a session", async () => {
    const session = await auth.register({
      firstName: "Ana",
      lastName: "Lopez",
      email: "ana@example.com",
      address: "Managua",
      phone: "88887777",
      password: "supersecret",
    });
    expect(session).toMatchObject({ roleId: 2, cartId: session.userId * 100 });
    expect(users.accounts[0].passwordHash).toBe("hashed:supersecret");
  });

  it("rejects a duplicate email", async () => {
    users.seed({ email: "ana@example.com", passwordHash: "x" });
    await expect(
      auth.register({ firstName: "A", lastName: "B", email: "ana@example.com", address: "x", phone: "88887777", password: "supersecret" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("logs in with the right password and records the login", async () => {
    const user = users.seed({ email: "ana@example.com", passwordHash: "hashed:secret123" });
    const session = await auth.login("ana@example.com", "secret123");
    expect(session.token).toBe(`token-${user.id}`);
    expect(users.logins).toEqual([user.id]);
  });

  it("gives the same error for a wrong password, unknown email and inactive user", async () => {
    users.seed({ email: "ana@example.com", passwordHash: "hashed:secret123" });
    users.seed({ email: "off@example.com", passwordHash: "hashed:secret123", status: "inactive" });

    const failures = await Promise.all(
      [
        ["ana@example.com", "wrong"],
        ["nobody@example.com", "secret123"],
        ["off@example.com", "secret123"],
      ].map(([email, password]) => auth.login(email, password).catch((error) => error)),
    );
    for (const failure of failures) {
      expect(failure).toBeInstanceOf(UnauthorizedError);
      expect(failure.message).toBe("Invalid email or password");
    }
  });

  it("revokes tokens issued before a password change", async () => {
    const user = users.seed({ email: "ana@example.com", passwordHash: "x" });
    await expect(auth.authenticate(`token-${user.id}`)).resolves.toEqual({ id: user.id, roleId: 2 });

    user.passwordChangedAt = new Date(2_000_000); // after the token's issuedAt of 1_000_000
    await expect(auth.authenticate(`token-${user.id}`)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("rejects malformed tokens and inactive users", async () => {
    const user = users.seed({ email: "off@example.com", passwordHash: "x", status: "inactive" });
    await expect(auth.authenticate("garbage")).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(auth.authenticate(`token-${user.id}`)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  describe("password reset", () => {
    it("stays silent for unknown emails", async () => {
      await expect(auth.requestPasswordReset("nobody@example.com")).resolves.toBeUndefined();
      expect(sentLinks).toEqual([]);
    });

    it("stores only a hash of the emailed token and lets it be used once", async () => {
      const user = users.seed({ email: "ana@example.com", passwordHash: "hashed:old" });
      await auth.requestPasswordReset("ana@example.com");

      const [{ token }] = sentLinks;
      expect(users.resetTokens.get(user.id)?.hash).not.toBe(token);

      await auth.resetPassword(token, "newpassword1");
      expect(user.passwordHash).toBe("hashed:newpassword1");
      expect(user.passwordChangedAt).toEqual(now);
      await expect(auth.resetPassword(token, "another-one-1")).rejects.toBeInstanceOf(ValidationError);
    });

    it("answers without waiting for the email, and survives a mailer that fails", async () => {
      users.seed({ email: "ana@example.com", passwordHash: "x" });
      const build = (sendResetLink: (to: string, token: string) => Promise<void>) =>
        new AuthService(
          users,
          hasher,
          tokens,
          { verify: async () => ({ email: "g@example.com", firstName: "G" }) },
          { sendResetLink },
          { ensureCart: async (userId) => userId * 100 },
          () => now,
        );
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);

      await expect(build(() => new Promise<void>(() => undefined)).requestPasswordReset("ana@example.com")).resolves.toBeUndefined();
      await expect(build(async () => { throw new Error("smtp blocked"); }).requestPasswordReset("ana@example.com")).resolves.toBeUndefined();
      await new Promise((resolve) => setImmediate(resolve));
      expect(errors).toHaveBeenCalledOnce();
      errors.mockRestore();
    });

    it("rejects an expired token", async () => {
      users.seed({ email: "ana@example.com", passwordHash: "x" });
      await auth.requestPasswordReset("ana@example.com");
      now = new Date(now.getTime() + 61 * 60 * 1000);
      await expect(auth.resetPassword(sentLinks[0].token, "newpassword1")).rejects.toBeInstanceOf(ValidationError);
    });
  });

  it("creates a customer on first Google login and reuses it afterwards", async () => {
    const first = await auth.loginWithGoogle("id-token");
    const second = await auth.loginWithGoogle("id-token");
    expect(second.userId).toBe(first.userId);
    expect(users.accounts).toHaveLength(1);
  });
});
