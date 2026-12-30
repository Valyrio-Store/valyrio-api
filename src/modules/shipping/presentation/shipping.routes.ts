import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { validate } from "../../../shared/http/middlewares/validate";
import { ShippingController } from "./shipping.controller";
import { createZoneSchema, updateZoneSchema, zoneIdParamsSchema } from "./shipping.schemas";

/** The zones are public (the checkout lists them); managing them is admin-only. */
export function createShippingRoutes(controller: ShippingController, authenticate: RequestHandler): Router {
  const router = Router();
  const adminOnly = [authenticate, authorize(Role.ADMIN)];

  router.get("/shipping-zones", asyncHandler(controller.listAvailable));

  router.get("/admin/cargo-routes", ...adminOnly, asyncHandler(controller.listRoutes));
  router.get("/admin/shipping-zones", ...adminOnly, asyncHandler(controller.listAll));
  router.post("/admin/shipping-zones", ...adminOnly, validate({ body: createZoneSchema }), asyncHandler(controller.create));
  router.patch("/admin/shipping-zones/:id", ...adminOnly, validate({ params: zoneIdParamsSchema, body: updateZoneSchema }), asyncHandler(controller.update));
  router.delete("/admin/shipping-zones/:id", ...adminOnly, validate({ params: zoneIdParamsSchema }), asyncHandler(controller.remove));

  return router;
}
