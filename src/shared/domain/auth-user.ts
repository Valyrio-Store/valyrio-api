/** The authenticated caller, as resolved from the access token. */
export interface AuthUser {
  id: number;
  roleId: number;
}

export const isAdmin = (user: AuthUser): boolean => user.roleId === 1;
