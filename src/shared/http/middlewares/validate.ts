import { RequestHandler } from "express";
import { AnyZodObject, ZodError } from "zod";
import { ValidationError } from "../../domain/errors";

interface RequestSchemas {
  body?: AnyZodObject;
  params?: AnyZodObject;
  query?: AnyZodObject;
}

export function toValidationError(error: ZodError, prefix?: string): ValidationError {
  const details = error.issues.map((issue) => ({
    field: [prefix, ...issue.path].filter(Boolean).join("."),
    message: issue.message,
  }));
  return new ValidationError("Request validation failed", details);
}

/** Validates and coerces the request with zod; parsed values replace the raw ones. */
export const validate =
  (schemas: RequestSchemas): RequestHandler =>
  (req, _res, next) => {
    for (const key of ["params", "query", "body"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) return next(toValidationError(result.error, key));
      if (key === "query") {
        // req.query is a getter in some Express setups; copy the parsed values onto it.
        Object.assign(req.query, result.data);
      } else {
        req[key] = result.data;
      }
    }
    next();
  };
