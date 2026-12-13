/** Role ids stored in the ROL table. The web app relies on these values. */
export const Role = {
  ADMIN: 1,
  CUSTOMER: 2,
  /** Delivers orders. Created by an admin, never self-registered. */
  COURIER: 3,
} as const;

export type RoleId = (typeof Role)[keyof typeof Role];
