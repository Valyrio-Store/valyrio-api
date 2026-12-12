import { OrderStatus } from "./order";

const FLOW: OrderStatus[] = ["pending_payment", "confirmed", "preparing", "out_for_delivery", "delivered"];

/**
 * Orders only move forward: pending_payment → confirmed → preparing →
 * out_for_delivery → delivered. Steps after `confirmed` may be skipped, but an
 * unpaid order must be confirmed first (that is when its invoice is issued).
 * Any open order can be cancelled; delivered and cancelled orders are final.
 */
export function allowedTransitions(from: OrderStatus): OrderStatus[] {
  if (from === "delivered" || from === "cancelled") return [];
  if (from === "pending_payment") return ["confirmed", "cancelled"];
  return [...FLOW.slice(FLOW.indexOf(from) + 1), "cancelled"];
}

export const canTransition = (from: OrderStatus, to: OrderStatus): boolean => allowedTransitions(from).includes(to);
