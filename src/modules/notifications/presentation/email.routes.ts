import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { imageUpload } from "../../../shared/http/middlewares/upload";
import { validate } from "../../../shared/http/middlewares/validate";
import { EmailController } from "./email.controller";
import { draftSchema, keyParamsSchema, updateBrandingSchema, updateTemplateSchema } from "./email.schemas";

/** Admin-only: the customer emails and the store identity they show. */
export function createEmailRoutes(controller: EmailController, authenticate: RequestHandler): Router {
  const router = Router();
  const adminOnly = [authenticate, authorize(Role.ADMIN)];
  const params = validate({ params: keyParamsSchema });

  router.get("/email-templates", ...adminOnly, asyncHandler(controller.list));
  router.get("/email-templates/:key", ...adminOnly, params, asyncHandler(controller.get));
  router.put("/email-templates/:key", ...adminOnly, validate({ params: keyParamsSchema, body: updateTemplateSchema }), asyncHandler(controller.update));
  router.delete("/email-templates/:key", ...adminOnly, params, asyncHandler(controller.reset));
  router.post("/email-templates/:key/preview", ...adminOnly, validate({ params: keyParamsSchema, body: draftSchema }), asyncHandler(controller.preview));
  router.post("/email-templates/:key/test", ...adminOnly, validate({ params: keyParamsSchema, body: draftSchema }), asyncHandler(controller.sendTest));

  router.get("/email-settings", ...adminOnly, asyncHandler(controller.getBranding));
  router.put("/email-settings", ...adminOnly, validate({ body: updateBrandingSchema }), asyncHandler(controller.updateBranding));
  router.post("/email-settings/logo", ...adminOnly, imageUpload.single("logo"), asyncHandler(controller.uploadLogo));

  return router;
}
