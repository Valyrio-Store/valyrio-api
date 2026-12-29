import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { validate } from "../../../shared/http/middlewares/validate";
import { SettingsController } from "./settings.controller";
import { updateSettingsSchema } from "./settings.schemas";

/** The values are public (the cart shows the dedication fee); changing them is admin-only. */
export function createSettingsRoutes(controller: SettingsController, authenticate: RequestHandler): Router {
  const router = Router();
  router.get("/store-settings", asyncHandler(controller.get));
  router.patch("/admin/store-settings", authenticate, authorize(Role.ADMIN), validate({ body: updateSettingsSchema }), asyncHandler(controller.update));
  return router;
}
