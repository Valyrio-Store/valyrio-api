import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { imageUpload } from "../../../shared/http/middlewares/upload";
import { validate } from "../../../shared/http/middlewares/validate";
import { userIdParamsSchema } from "../../../shared/http/schemas";
import { UserController } from "./user.controller";
import { createStaffSchema, listUsersQuerySchema, updateOrderAlertsSchema, updateProfileSchema, updateRoleSchema, updateStatusSchema } from "./user.schemas";

export function createUserRoutes(controller: UserController, authenticate: RequestHandler): Router {
  const router = Router();
  const adminOnly = [authenticate, authorize(Role.ADMIN)];

  // The signed-in user's own data
  router.get("/me", authenticate, asyncHandler(controller.getMe));
  router.patch(
    "/me",
    authenticate,
    imageUpload.single("avatar"),
    validate({ body: updateProfileSchema }),
    asyncHandler(controller.updateMe),
  );

  // Administration
  router.get("/users", ...adminOnly, validate({ query: listUsersQuerySchema }), asyncHandler(controller.list));
  router.post("/users", ...adminOnly, imageUpload.single("avatar"), validate({ body: createStaffSchema }), asyncHandler(controller.createStaff));
  router.get("/users/:userId", ...adminOnly, validate({ params: userIdParamsSchema }), asyncHandler(controller.getById));
  router.patch(
    "/users/:userId/status",
    ...adminOnly,
    validate({ params: userIdParamsSchema, body: updateStatusSchema }),
    asyncHandler(controller.updateStatus),
  );

  router.patch(
    "/users/:userId/order-alerts",
    ...adminOnly,
    validate({ params: userIdParamsSchema, body: updateOrderAlertsSchema }),
    asyncHandler(controller.updateOrderAlerts),
  );

  router.patch(
    "/users/:userId/role",
    ...adminOnly,
    validate({ params: userIdParamsSchema, body: updateRoleSchema }),
    asyncHandler(controller.updateRole),
  );

  return router;
}
