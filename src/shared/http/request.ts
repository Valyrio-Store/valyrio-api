import { Request } from "express";
import { AuthUser } from "../domain/auth-user";
import { UnauthorizedError } from "../domain/errors";
import { UploadedFile } from "../application/file-storage";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/** Returns the authenticated user; use only behind the `authenticate` middleware. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}

export function toUploadedFile(file: Express.Multer.File): UploadedFile {
  return { originalName: file.originalname, mimeType: file.mimetype, buffer: file.buffer };
}

export function uploadedFiles(req: Request): UploadedFile[] {
  const files = Array.isArray(req.files) ? req.files : [];
  return files.map(toUploadedFile);
}
