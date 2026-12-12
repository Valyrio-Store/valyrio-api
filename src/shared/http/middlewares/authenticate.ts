import { RequestHandler } from "express";
import { AuthUser } from "../../domain/auth-user";
import { ForbiddenError, UnauthorizedError } from "../../domain/errors";
import { RoleId } from "../../domain/roles";

export type TokenAuthenticator = (token: string) => Promise<AuthUser>;

/** Requires a valid `Authorization: Bearer <token>` header and sets `req.user`. */
export const createAuthenticate =
  (authenticator: TokenAuthenticator): RequestHandler =>
  (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return next(new UnauthorizedError("Missing bearer token"));

    authenticator(header.slice("Bearer ".length).trim())
      .then((user) => {
        req.user = user;
        next();
      })
      .catch(next);
  };

/**
 * Like `authenticate`, but anonymous requests pass through without `req.user`.
 * A token that is present but invalid is still rejected.
 */
export const createOptionalAuthenticate =
  (authenticator: TokenAuthenticator): RequestHandler =>
  (req, res, next) => {
    if (!req.headers.authorization) return next();
    createAuthenticate(authenticator)(req, res, next);
  };

/** Allows the request only for the given roles. Must run after `authenticate`. */
export const authorize =
  (...roles: RoleId[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.roleId as RoleId)) return next(new ForbiddenError());
    next();
  };
