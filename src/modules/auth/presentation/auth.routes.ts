import { RequestHandler, Router } from "express";
import { asyncHandler } from "../../../shared/http/async-handler";
import { validate } from "../../../shared/http/middlewares/validate";
import { AuthController } from "./auth.controller";
import {
  forgotPasswordSchema,
  googleLoginSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth.schemas";

export function createAuthRoutes(controller: AuthController, rateLimiter: RequestHandler): Router {
  const router = Router();

  router.use("/auth", rateLimiter);
  router.post("/auth/register", validate({ body: registerSchema }), asyncHandler(controller.register));
  router.post("/auth/login", validate({ body: loginSchema }), asyncHandler(controller.login));
  router.post("/auth/google", validate({ body: googleLoginSchema }), asyncHandler(controller.loginWithGoogle));
  router.post(
    "/auth/forgot-password",
    validate({ body: forgotPasswordSchema }),
    asyncHandler(controller.forgotPassword),
  );
  router.post(
    "/auth/reset-password",
    validate({ body: resetPasswordSchema }),
    asyncHandler(controller.resetPassword),
  );

  return router;
}
