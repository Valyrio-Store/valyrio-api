import { Prisma, PrismaClient } from "@prisma/client";
import { Role } from "../../../shared/domain/roles";
import { AbandonedCart, AbandonedCartSource } from "../domain/abandoned-cart";

const cartInclude = {
  user: { select: { email: true, status: true, profile: { select: { firstName: true } } } },
  items: {
    orderBy: { id: "asc" },
    include: {
      size: { select: { name: true } },
      product: { select: { name: true, price: true, images: { orderBy: { id: "asc" }, take: 1, select: { url: true } } } },
    },
  },
} satisfies Prisma.CartInclude;

type CartRecord = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

const money = (value: Prisma.Decimal) => value.toNumber();

const toAbandoned = (cart: CartRecord): AbandonedCart => {
  const items = cart.items.map((item) => ({
    name: item.product.name,
    size: item.size?.name ?? null,
    quantity: item.quantity,
    amount: Math.round(money(item.product.price) * item.quantity * 100) / 100,
    imageUrl: item.product.images[0]?.url ?? null,
  }));
  return {
    cartId: cart.id,
    recipient: { email: cart.user!.email, firstName: cart.user!.profile?.firstName ?? "" },
    items,
    total: Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100,
  };
};

export class PrismaAbandonedCartSource implements AbandonedCartSource {
  constructor(private readonly db: PrismaClient) {}

  async findAbandoned(inactiveSince: Date, limit: number): Promise<AbandonedCart[]> {
    const carts = await this.db.cart.findMany({
      where: {
        lastActivityAt: { lt: inactiveSince },
        reminderSentAt: null,
        userId: { not: null },
        items: { some: {} },
        user: { status: "Activo", roleId: Role.CUSTOMER },
      },
      include: cartInclude,
      orderBy: { lastActivityAt: "asc" },
      take: limit,
    });
    return carts.map(toAbandoned);
  }

  async markReminded(cartId: number, at: Date): Promise<void> {
    await this.db.cart.update({ where: { id: cartId }, data: { reminderSentAt: at } });
  }
}
