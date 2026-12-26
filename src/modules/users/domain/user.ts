export type UserStatus = "active" | "inactive";

/** Credentials and state needed to authenticate a user. */
export interface UserAccount {
  id: number;
  email: string;
  passwordHash: string;
  roleId: number;
  status: UserStatus;
  passwordChangedAt: Date | null;
}

export interface UserProfile {
  id: number;
  email: string;
  phone: string | null;
  role: string;
  roleId: number;
  status: UserStatus;
  lastLoginAt: Date | null;
  firstName: string | null;
  lastName: string | null;
  address: string | null;
  avatarUrl: string | null;
}

/** Profile plus what the user has bought, for the admin. Only paid, non-cancelled orders count. */
export interface UserSummary extends UserProfile {
  orderCount: number;
  /** In córdobas. */
  totalSpentNio: number;
}

export interface UserFilter {
  status?: UserStatus;
  role?: "admin" | "customer" | "courier";
  /** Matches email, first name or last name. */
  search?: string;
}

export interface NewUser {
  email: string;
  passwordHash: string;
  roleId: number;
  firstName: string;
  lastName: string;
  address: string;
  phone?: string | null;
  avatarUrl?: string | null;
}

export interface ProfileChanges {
  email?: string;
  phone?: string | null;
  firstName?: string;
  lastName?: string;
  address?: string;
  avatarUrl?: string;
}
