import { ErrorRequestHandler, RequestHandler } from "express";
import { MulterError } from "multer";
import { Prisma } from "@prisma/client";
import { AppError, NotFoundError, ValidationError } from "../../domain/errors";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.path}`));
};

function normalize(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof MulterError) return new ValidationError(error.message);
  if (error instanceof SyntaxError && "body" in error) return new ValidationError("Malformed JSON body");
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return new NotFoundError("Resource");
  }
  return new AppError(500, "INTERNAL_ERROR", "Internal server error");
}

/** Sends every error as `{ error: { code, message, details? } }`. */
export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const appError = normalize(error);
  if (appError.status >= 500) {
    console.error(`[${req.method} ${req.originalUrl}]`, error);
  }
  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details ? { details: appError.details } : {}),
    },
  });
};
