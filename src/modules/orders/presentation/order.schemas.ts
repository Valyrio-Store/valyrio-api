import { z } from "zod";
import { dateString, idParam, paginationQuery } from "../../../shared/http/schemas";
import { ORDER_STATUSES } from "../domain/order";

const orderStatus = z.enum(ORDER_STATUSES as [string, ...string[]]);
const paymentMethod = z.enum(["paypal", "whatsapp"]);

export const deliverySchema = z.object({
  address: z.string().trim().min(5, "Enter the delivery address").max(300),
  phone: z.string().trim().min(8, "Enter a phone number").max(30),
  notes: z.string().trim().max(500).optional(),
  /** Delivery zone (`GET /shipping-zones`). The fee is set by the store, never by the request. */
  zoneId: idParam,
});

/** Text for the gift card. Adding one charges the store's dedication fee, which the server sets. */
export const dedicationSchema = z.string().trim().min(1).max(160).optional();

export const placeOrderSchema = z.object({
  /** Pay through WhatsApp: the order is created and sent to the store. PayPal has its own endpoints. */
  paymentMethod: z.literal("whatsapp"),
  delivery: deliverySchema,
  dedication: dedicationSchema,
});

const filters = {
  status: orderStatus.optional(),
  paymentMethod: paymentMethod.optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  dedication: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
};

export const listOrdersQuerySchema = z
  .object({ ...paginationQuery, ...filters, userId: idParam.optional(), courierId: idParam.optional() })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "`from` must not be after `to`",
    path: ["from"],
  });

export const listMyOrdersQuerySchema = z.object({ ...paginationQuery, ...filters });

export const orderIdParamsSchema = z.object({ id: idParam });

export const changeStatusSchema = z.object({
  status: orderStatus,
  note: z.string().trim().max(300).optional(),
});

export const assignCourierSchema = z.object({ courierId: idParam.nullable() });

export const listDeliveriesQuerySchema = z.object({ ...paginationQuery, ...filters });
