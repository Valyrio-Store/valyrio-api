import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { imageUpload } from "../../../shared/http/middlewares/upload";
import { validate } from "../../../shared/http/middlewares/validate";
import { userIdParamsSchema } from "../../../shared/http/schemas";
import { UserController } from "./user.controller";
import { updateProfileSchema, updateStatusSchema } from "./user.schemas";

export function createUserRoutes(controller: UserController, authenticate: RequestHandler): Router {
  const router = Router();

  router.get("/users", authenticate, authorize(Role.ADMIN), asyncHandler(controller.list));
  router.get(
    "/users/:userId",
    authenticate,
    validate({ params: userIdParamsSchema }),
    asyncHandler(controller.getById),
  );
  router.patch(
    "/users/:userId",
    authenticate,
    imageUpload.single("avatar"),
    validate({ params: userIdParamsSchema, body: updateProfileSchema }),
    asyncHandler(controller.update),
  );
  router.patch(
    "/users/:userId/status",
    authenticate,
    authorize(Role.ADMIN),
    validate({ params: userIdParamsSchema, body: updateStatusSchema }),
    asyncHandler(controller.updateStatus),
  );

  return router;
}
