/** A cart is abandoned after 3 days without activity. Long enough to not bother someone still browsing, short enough to still be fresh. */
export const ABANDONED_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

export interface AbandonedCartLine {
  name: string;
  size: string | null;
  quantity: number;
  amount: number;
  imageUrl: string | null;
}

export interface AbandonedCart {
  cartId: number;
  recipient: { email: string; firstName: string };
  items: AbandonedCartLine[];
  total: number;
}

export interface AbandonedCartSource {
  /** Carts with items, idle since `inactiveSince`, that have not been reminded yet, of active customers. */
  findAbandoned(inactiveSince: Date, limit: number): Promise<AbandonedCart[]>;
  markReminded(cartId: number, at: Date): Promise<void>;
}
