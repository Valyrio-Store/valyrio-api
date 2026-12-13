import { RequestHandler, Router } from "express";
import { asyncHandler } from "../../../shared/http/async-handler";
import { validate } from "../../../shared/http/middlewares/validate";
import { idParamsSchema } from "../../../shared/http/schemas";
import { InvoiceController } from "./invoice.controller";

export function createInvoiceRoutes(controller: InvoiceController, authenticate: RequestHandler): Router {
  const router = Router();

  router.get("/me/invoices", authenticate, asyncHandler(controller.listMine));
  router.get("/invoices/:id", authenticate, validate({ params: idParamsSchema }), asyncHandler(controller.getById));

  return router;
}
