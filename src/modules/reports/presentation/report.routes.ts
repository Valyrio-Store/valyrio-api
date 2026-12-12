import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { ReportController } from "./report.controller";

export function createReportRoutes(controller: ReportController, authenticate: RequestHandler): Router {
  const router = Router();

  router.use("/reports", authenticate, authorize(Role.ADMIN));
  router.get("/reports/sales-summary", asyncHandler(controller.salesSummary));
  router.post("/reports/biweekly", asyncHandler(controller.generateBiweekly));

  return router;
}
