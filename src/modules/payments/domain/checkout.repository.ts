import { CheckoutCart, PaidOrder, PlacedOrder } from "./payment";

export interface CheckoutRepository {
  findCart(userId: number): Promise<CheckoutCart | null>;
  findPlacedOrder(paypalOrderId: string): Promise<(PlacedOrder & { userId: number }) | null>;
  /**
   * Atomically stores the order, its invoice and its lines, takes the units
   * out of stock (marking products sold out when no stock is left) and empties the cart.
   */
  recordPaidOrder(order: PaidOrder): Promise<PlacedOrder>;
}
