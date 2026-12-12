import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { validate } from "../../../shared/http/middlewares/validate";
import { userIdParamsSchema } from "../../../shared/http/schemas";
import { OrderController } from "./order.controller";

export function createOrderRoutes(controller: OrderController, authenticate: RequestHandler): Router {
  const router = Router();

  router.get("/orders", authenticate, authorize(Role.ADMIN), asyncHandler(controller.list));
  router.get(
    "/users/:userId/orders",
    authenticate,
    validate({ params: userIdParamsSchema }),
    asyncHandler(controller.listForUser),
  );

  return router;
}
