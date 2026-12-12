export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hash: string): Promise<boolean>;
}

export interface AccessTokenPayload {
  userId: number;
  roleId: number;
  /** Issued-at time in milliseconds. */
  issuedAt: number;
}

export interface TokenService {
  sign(payload: { userId: number; roleId: number }): string;
  /** Throws when the token is invalid or expired. */
  verify(token: string): AccessTokenPayload;
}

export interface GoogleIdentity {
  email: string;
  firstName?: string;
  lastName?: string;
  pictureUrl?: string;
}

export interface GoogleTokenVerifier {
  /** Throws when the Google ID token is invalid. */
  verify(idToken: string): Promise<GoogleIdentity>;
}

export interface PasswordResetMailer {
  sendResetLink(to: string, token: string): Promise<void>;
}

/** Ensures the user has a cart and returns its id. */
export interface CartProvisioner {
  ensureCart(userId: number): Promise<number>;
}
