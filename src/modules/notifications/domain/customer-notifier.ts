import { Order } from "../../orders/domain/order";

/**
 * What the rest of the app announces to customers. Every call is fire-and-forget:
 * a mail that fails is logged, never allowed to break the request that caused it.
 */
export interface CustomerNotifier {
  welcome(userId: number): Promise<void>;
  cartItemAdded(userId: number, item: { name: string; size: string | null; quantity: number; amount: number; imageUrl: string | null }): Promise<void>;
  orderPlaced(order: Order, whatsappUrl: string | null): Promise<void>;
  orderStatusChanged(order: Order): Promise<void>;
}

/** Used when no mail is configured, and in tests. */
export const noNotifications: CustomerNotifier = {
  welcome: async () => undefined,
  cartItemAdded: async () => undefined,
  orderPlaced: async () => undefined,
  orderStatusChanged: async () => undefined,
};
