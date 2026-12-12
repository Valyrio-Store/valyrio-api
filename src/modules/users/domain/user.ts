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

/** Profile plus purchase totals, for the admin user list. */
export interface UserSummary extends UserProfile {
  orderCount: number;
  totalSpent: number;
}

export interface NewUser {
  email: string;
  passwordHash: string;
  roleId: number;
  firstName: string;
  lastName: string;
  address: string;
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
