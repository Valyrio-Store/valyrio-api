import { AuthUser, isAdmin } from "../domain/auth-user";
import { ForbiddenError } from "../domain/errors";

/** Customers can only access their own data; admins can access anyone's. */
export function assertCanAccessUser(requester: AuthUser, userId: number): void {
  if (requester.id !== userId && !isAdmin(requester)) throw new ForbiddenError();
}
