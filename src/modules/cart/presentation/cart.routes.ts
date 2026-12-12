import { RequestHandler, Router } from "express";
import { asyncHandler } from "../../../shared/http/async-handler";
import { validate } from "../../../shared/http/middlewares/validate";
import { CartController } from "./cart.controller";
import { addCartItemSchema, cartItemParamsSchema, updateCartItemSchema } from "./cart.schemas";

/** The cart always belongs to the authenticated user. */
export function createCartRoutes(controller: CartController, authenticate: RequestHandler): Router {
  const router = Router();

  router.use("/cart", authenticate);
  router.get("/cart", asyncHandler(controller.get));
  router.post("/cart/items", validate({ body: addCartItemSchema }), asyncHandler(controller.addItem));
  router.patch(
    "/cart/items/:itemId",
    validate({ params: cartItemParamsSchema, body: updateCartItemSchema }),
    asyncHandler(controller.updateItem),
  );
  router.delete("/cart/items/:itemId", validate({ params: cartItemParamsSchema }), asyncHandler(controller.removeItem));

  return router;
}
