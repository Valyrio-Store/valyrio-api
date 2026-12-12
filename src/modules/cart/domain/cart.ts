export interface CartLine {
  id: number;
  productId: number;
  name: string;
  description: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  size: { id: number; name: string } | null;
  imageUrl: string | null;
  hoverImageUrl: string | null;
}

export interface Cart {
  id: number;
  items: CartLine[];
  total: number;
}

/** Minimal data about a cart line, used to check ownership and stock. */
export interface CartItemRef {
  id: number;
  cartId: number;
  ownerId: number | null;
  productId: number;
  sizeId: number | null;
  quantity: number;
}

export const cartTotal = (items: Pick<CartLine, "unitPrice" | "quantity">[]): number =>
  Math.round(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0) * 100) / 100;
