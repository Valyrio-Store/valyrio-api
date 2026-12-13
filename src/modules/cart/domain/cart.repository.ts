import { Cart, CartItemRef } from "./cart";

export interface CartRepository {
  /** Returns the id of the user's cart, creating it if needed. */
  ensureForUser(userId: number): Promise<number>;
  findByUser(userId: number): Promise<Cart | null>;
  findItem(itemId: number): Promise<CartItemRef | null>;
  findItemFor(cartId: number, productId: number, sizeId: number | null): Promise<CartItemRef | null>;
  addItem(cartId: number, productId: number, sizeId: number | null, quantity: number): Promise<void>;
  updateItem(itemId: number, changes: { quantity: number; sizeId: number | null }): Promise<void>;
  removeItem(itemId: number): Promise<void>;
  /** Records a change: moves the last-activity time and clears any reminder that was sent. */
  markActive(cartId: number, at: Date): Promise<void>;
  /** Recomputes the stored cart total from its items. */
  refreshTotal(cartId: number): Promise<void>;
}
