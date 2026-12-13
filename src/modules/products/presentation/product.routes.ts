import { RequestHandler, Router } from "express";
import { Role } from "../../../shared/domain/roles";
import { asyncHandler } from "../../../shared/http/async-handler";
import { authorize } from "../../../shared/http/middlewares/authenticate";
import { imageUpload } from "../../../shared/http/middlewares/upload";
import { validate } from "../../../shared/http/middlewares/validate";
import { idParamsSchema } from "../../../shared/http/schemas";
import { MAX_PRODUCT_IMAGES } from "../domain/product";
import { ProductController } from "./product.controller";
import { createProductSchema, listProductsQuerySchema, updateProductSchema } from "./product.schemas";

export function createProductRoutes(
  controller: ProductController,
  authenticate: RequestHandler,
  optionalAuthenticate: RequestHandler,
): Router {
  const router = Router();
  const adminOnly = [authenticate, authorize(Role.ADMIN)];
  const images = imageUpload.array("images", MAX_PRODUCT_IMAGES);

  router.get(
    "/products",
    optionalAuthenticate,
    validate({ query: listProductsQuerySchema }),
    asyncHandler(controller.list),
  );
  router.get("/products/inventory-summary", ...adminOnly, asyncHandler(controller.inventorySummary));
  router.get(
    "/products/:id",
    optionalAuthenticate,
    validate({ params: idParamsSchema }),
    asyncHandler(controller.getById),
  );
  router.post(
    "/products",
    ...adminOnly,
    images,
    validate({ body: createProductSchema }),
    asyncHandler(controller.create),
  );
  router.put(
    "/products/:id",
    ...adminOnly,
    images,
    validate({ params: idParamsSchema, body: updateProductSchema }),
    asyncHandler(controller.update),
  );
  router.delete("/products/:id", ...adminOnly, validate({ params: idParamsSchema }), asyncHandler(controller.remove));

  return router;
}
