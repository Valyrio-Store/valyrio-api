import { Prisma, PrismaClient } from "@prisma/client";
import { Cart, CartItemRef, cartTotal } from "../domain/cart";
import { CartRepository } from "../domain/cart.repository";

const cartInclude = {
  items: {
    orderBy: { id: "asc" },
    include: {
      size: true,
      product: { include: { images: { orderBy: { id: "asc" }, take: 2 } } },
    },
  },
} satisfies Prisma.CartInclude;

type CartRecord = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

const toCart = (record: CartRecord): Cart => {
  const items = record.items.map((item) => {
    const unitPrice = item.product.price.toNumber();
    return {
      id: item.id,
      productId: item.productId,
      name: item.product.name,
      description: item.product.description,
      unitPrice,
      quantity: item.quantity,
      lineTotal: Math.round(unitPrice * item.quantity * 100) / 100,
      size: item.size ? { id: item.size.id, name: item.size.name } : null,
      imageUrl: item.product.images[0]?.url ?? null,
      hoverImageUrl: item.product.images[1]?.url ?? null,
    };
  });
  return { id: record.id, items, total: cartTotal(items) };
};

const toItemRef = (item: Prisma.CartItemGetPayload<{ include: { cart: true } }>): CartItemRef => ({
  id: item.id,
  cartId: item.cartId,
  ownerId: item.cart.userId,
  productId: item.productId,
  sizeId: item.sizeId,
  quantity: item.quantity,
});

export class PrismaCartRepository implements CartRepository {
  constructor(private readonly db: PrismaClient) {}

  async ensureForUser(userId: number): Promise<number> {
    const cart = await this.db.cart.upsert({
      where: { userId },
      update: {},
      create: { userId, total: 0 },
      select: { id: true },
    });
    return cart.id;
  }

  async findByUser(userId: number): Promise<Cart | null> {
    const record = await this.db.cart.findUnique({ where: { userId }, include: cartInclude });
    return record && toCart(record);
  }

  async findItem(itemId: number): Promise<CartItemRef | null> {
    const item = await this.db.cartItem.findUnique({ where: { id: itemId }, include: { cart: true } });
    return item && toItemRef(item);
  }

  async findItemFor(cartId: number, productId: number, sizeId: number | null): Promise<CartItemRef | null> {
    const item = await this.db.cartItem.findFirst({
      where: { cartId, productId, sizeId },
      include: { cart: true },
    });
    return item && toItemRef(item);
  }

  async addItem(cartId: number, productId: number, sizeId: number | null, quantity: number): Promise<void> {
    await this.db.cartItem.create({ data: { cartId, productId, sizeId, quantity } });
  }

  async updateItem(itemId: number, changes: { quantity: number; sizeId: number | null }): Promise<void> {
    await this.db.cartItem.update({ where: { id: itemId }, data: changes });
  }

  async removeItem(itemId: number): Promise<void> {
    await this.db.cartItem.delete({ where: { id: itemId } });
  }

  async markActive(cartId: number, at: Date): Promise<void> {
    await this.db.cart.update({ where: { id: cartId }, data: { lastActivityAt: at, reminderSentAt: null } });
  }

  async refreshTotal(cartId: number): Promise<void> {
    const items = await this.db.cartItem.findMany({
      where: { cartId },
      select: { quantity: true, product: { select: { price: true } } },
    });
    const total = cartTotal(items.map((item) => ({ unitPrice: item.product.price.toNumber(), quantity: item.quantity })));
    await this.db.cart.update({ where: { id: cartId }, data: { total } });
  }
}
