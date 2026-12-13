import { RequestHandler, Router } from "express";
import { asyncHandler } from "../../../shared/http/async-handler";
import { validate } from "../../../shared/http/middlewares/validate";
import { PaymentController } from "./payment.controller";
import { createPayPalPaymentSchema, paypalOrderParamsSchema } from "./payment.schemas";

export function createPaymentRoutes(controller: PaymentController, authenticate: RequestHandler): Router {
  const router = Router();

  router.post(
    "/payments/paypal",
    authenticate,
    validate({ body: createPayPalPaymentSchema }),
    asyncHandler(controller.create),
  );
  router.post(
    "/payments/paypal/:paypalOrderId/capture",
    authenticate,
    validate({ params: paypalOrderParamsSchema }),
    asyncHandler(controller.capture),
  );

  return router;
}
