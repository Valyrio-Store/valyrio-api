import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { validate } from "../../../shared/http/middlewares/validate";
import { OrderController } from "./order.controller";
import {
  assignCourierSchema,
  changeStatusSchema,
  listDeliveriesQuerySchema,
  listMyOrdersQuerySchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
  placeOrderSchema,
} from "./order.schemas";

export function createOrderRoutes(controller: OrderController, authenticate: RequestHandler): Router {
  const router = Router();
  const adminOnly = [authenticate, authorize(Role.ADMIN)];

  router.get("/orders/shipping-quote", authenticate, asyncHandler(controller.shippingQuote));
  router.post("/orders", authenticate, validate({ body: placeOrderSchema }), asyncHandler(controller.place));
  router.get("/orders", ...adminOnly, validate({ query: listOrdersQuerySchema }), asyncHandler(controller.list));
  router.get("/orders/counts", ...adminOnly, asyncHandler(controller.counts));
  router.get("/orders/:id", authenticate, validate({ params: orderIdParamsSchema }), asyncHandler(controller.get));
  router.patch(
    "/orders/:id/status",
    authenticate,
    validate({ params: orderIdParamsSchema, body: changeStatusSchema }),
    asyncHandler(controller.changeStatus),
  );

  router.patch(
    "/orders/:id/courier",
    ...adminOnly,
    validate({ params: orderIdParamsSchema, body: assignCourierSchema }),
    asyncHandler(controller.assignCourier),
  );

  router.get(
    "/me/deliveries",
    authenticate,
    authorize(Role.COURIER),
    validate({ query: listDeliveriesQuerySchema }),
    asyncHandler(controller.listDeliveries),
  );
  router.get("/me/orders", authenticate, validate({ query: listMyOrdersQuerySchema }), asyncHandler(controller.listMine));

  return router;
}
