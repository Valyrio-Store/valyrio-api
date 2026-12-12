import { RequestHandler, Router } from "express";
import { asyncHandler } from "../../../shared/http/async-handler";
import { validate } from "../../../shared/http/middlewares/validate";
import { PaymentController } from "./payment.controller";
import { paypalOrderParamsSchema } from "./payment.schemas";

export function createPaymentRoutes(controller: PaymentController, authenticate: RequestHandler): Router {
  const router = Router();

  router.post("/payments", authenticate, asyncHandler(controller.create));
  router.post(
    "/payments/:paypalOrderId/capture",
    authenticate,
    validate({ params: paypalOrderParamsSchema }),
    asyncHandler(controller.capture),
  );

  return router;
}
