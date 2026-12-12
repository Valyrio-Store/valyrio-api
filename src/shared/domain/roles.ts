/** Role ids stored in the ROL table. The web app relies on these values. */
export const Role = {
  ADMIN: 1,
  CUSTOMER: 2,
} as const;

export type RoleId = (typeof Role)[keyof typeof Role];
