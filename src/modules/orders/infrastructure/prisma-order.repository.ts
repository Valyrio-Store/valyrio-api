import { Prisma, PrismaClient } from "@prisma/client";
import { Page, PageRequest, skip } from "../../../shared/application/pagination";
import { BusinessRuleError, ConflictError } from "../../../shared/domain/errors";
import { createInvoice } from "../../invoices/infrastructure/invoice-writer";
import { nioPrices } from "../../payments/domain/nio-prices";
import { PaymentSnapshot } from "../../payments/domain/payment";
import { syncProductStatuses } from "../../products/infrastructure/product-status";
import { Order, ORDER_STATUSES, orderCode, OrderListItem, OrderStatus } from "../domain/order";
import { allowedTransitions } from "../domain/order-status";
import { CourierAssignment, OrderDraft, OrderFilter, OrderRepository, StatusChange } from "../domain/order.repository";

const customerSelect = {
  select: { id: true, email: true, profile: { select: { firstName: true, lastName: true } } },
} satisfies Prisma.OrderInclude["user"];

const courierSelect = {
  select: { id: true, email: true, phone: true, profile: { select: { firstName: true, lastName: true } } },
} satisfies Prisma.OrderInclude["courier"];

const orderInclude = {
  user: customerSelect,
  courier: courierSelect,
  invoice: { select: { id: true } },
  items: {
    orderBy: { id: "asc" },
    include: {
      size: { select: { name: true } },
      product: { select: { name: true, images: { orderBy: { id: "asc" }, take: 1, select: { url: true } } } },
    },
  },
  events: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { actor: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } } },
  },
} satisfies Prisma.OrderInclude;

type OrderRecord = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;
type Named = { email: string; profile: { firstName: string; lastName: string } | null };
type CourierRecord = (Named & { id: number; phone: string | null }) | null;

const displayName = (user: Named): string => {
  const full = user.profile ? `${user.profile.firstName} ${user.profile.lastName}`.trim() : "";
  return full || user.email;
};

const toCourier = (courier: CourierRecord) =>
  courier ? { id: courier.id, name: displayName(courier), phone: courier.phone } : null;

const toOrder = (record: OrderRecord): Order => ({
  id: record.id,
  code: orderCode(record.id),
  status: record.status,
  paymentMethod: record.paymentMethod,
  total: record.total.toNumber(),
  currency: record.currency,
  totalNio: record.totalNio.toNumber(),
  exchangeRate: record.exchangeRate?.toNumber() ?? null,
  delivery: { address: record.deliveryAddress, phone: record.contactPhone, notes: record.notes },
  shipping: {
    zone: record.shippingZoneName,
    carrier: record.shippingCarrier,
    amountNio: record.shippingNio.toNumber(),
    toBeArranged: record.shippingCarrier === "cargo_trans",
  },
  dedication: record.dedicationMessage ? { message: record.dedicationMessage, amountNio: record.dedicationNio.toNumber() } : null,
  payerEmail: record.payerEmail,
  payerName: record.payerName,
  paidAt: record.paidAt,
  createdAt: record.createdAt,
  invoiceId: record.invoice?.id ?? null,
  refundPending: record.status === "cancelled" && record.paymentMethod === "paypal" && record.paidAt !== null,
  nextStatuses: allowedTransitions(record.status),
  customer: { id: record.user.id, name: displayName(record.user), email: record.user.email },
  courier: toCourier(record.courier),
  items: record.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    productName: item.product.name,
    size: item.size?.name ?? null,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toNumber(),
    subtotal: item.subtotal.toNumber(),
    imageUrl: item.product.images[0]?.url ?? null,
  })),
  timeline: record.events.map((event) => ({
    status: event.status,
    note: event.note,
    actor: event.actor ? displayName(event.actor) : null,
    createdAt: event.createdAt,
  })),
});

/** PayPal orders store line prices in US$; the store shows every line in córdobas. */
async function inCordobas(db: Prisma.TransactionClient, record: OrderRecord): Promise<Order> {
  const order = toOrder(record);
  if (record.paymentMethod !== "paypal") return order;

  const payment = record.paypalOrderId
    ? await db.payment.findUnique({ where: { paypalOrderId: record.paypalOrderId }, select: { snapshot: true } })
    : null;
  const snapshot = (payment?.snapshot ?? undefined) as PaymentSnapshot | undefined;
  return {
    ...order,
    items: order.items.map((item, index) => ({
      ...item,
      ...nioPrices({ ...item, sizeId: record.items[index].sizeId }, order.exchangeRate, snapshot),
    })),
  };
}

const listInclude = {
  user: customerSelect,
  courier: courierSelect,
  invoice: { select: { id: true } },
  items: { select: { quantity: true, product: { select: { name: true } } } },
} satisfies Prisma.OrderInclude;

const toListItem = (record: Prisma.OrderGetPayload<{ include: typeof listInclude }>): OrderListItem => ({
  id: record.id,
  code: orderCode(record.id),
  status: record.status,
  paymentMethod: record.paymentMethod,
  total: record.total.toNumber(),
  currency: record.currency,
  totalNio: record.totalNio.toNumber(),
  itemCount: record.items.reduce((sum, item) => sum + item.quantity, 0),
  products: record.items.map((item) => item.product.name),
  customer: { id: record.user.id, name: displayName(record.user), email: record.user.email },
  courier: toCourier(record.courier),
  deliveryAddress: record.deliveryAddress,
  hasDedication: record.dedicationMessage !== null,
  invoiceId: record.invoice?.id ?? null,
  createdAt: record.createdAt,
});

const toWhere = (filter: OrderFilter): Prisma.OrderWhereInput => ({
  userId: filter.userId,
  courierId: filter.courierId,
  status: filter.statuses ? { in: filter.statuses } : filter.status,
  paymentMethod: filter.paymentMethod,
  ...(filter.dedication === undefined ? {} : { dedicationMessage: filter.dedication ? { not: null } : null }),
  ...(filter.from || filter.until ? { createdAt: { gte: filter.from, lt: filter.until } } : {}),
});

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly db: PrismaClient) {}

  place(draft: OrderDraft): Promise<Order> {
    return this.db.$transaction(async (tx) => {
      if (draft.paypalOrderId) {
        const existing = await tx.order.findUnique({ where: { paypalOrderId: draft.paypalOrderId }, include: orderInclude });
        if (existing) return inCordobas(tx, existing);
      }

      const order = await tx.order.create({
        data: {
          userId: draft.userId,
          paypalOrderId: draft.paypalOrderId,
          status: draft.status,
          paymentMethod: draft.paymentMethod,
          currency: draft.currency,
          total: draft.total,
          totalNio: draft.totalNio,
          exchangeRate: draft.exchangeRate,
          deliveryAddress: draft.delivery.address,
          contactPhone: draft.delivery.phone,
          notes: draft.delivery.notes,
          shippingNio: draft.shipping.amountNio,
          dedicationMessage: draft.dedication?.message ?? null,
          dedicationNio: draft.dedication?.amountNio ?? 0,
          shippingZoneId: draft.shipping.zoneId,
          shippingZoneName: draft.shipping.zoneName,
          shippingCarrier: draft.shipping.carrier,
          payerEmail: draft.payer?.email,
          payerName: draft.payer?.name,
          paidAt: draft.paidAt,
          items: {
            create: draft.lines.map((line) => ({
              productId: line.productId,
              sizeId: line.sizeId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              subtotal: line.subtotal,
            })),
          },
        },
      });

      const warnings = await takeStock(tx, draft);
      await syncProductStatuses(tx, draft.lines.map((line) => line.productId));

      if (draft.invoice) await createInvoice(tx, order.id, draft.invoice, draft.total);

      await tx.orderEvent.create({
        data: { orderId: order.id, status: draft.status, note: [draft.note, ...warnings].join(". ") },
      });

      // The cart has become the order.
      const cart = await tx.cart.findUnique({ where: { userId: draft.userId }, select: { id: true } });
      if (cart) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        await tx.cart.update({ where: { id: cart.id }, data: { total: 0 } });
      }

      return inCordobas(tx, await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude }));
    });
  }

  async findById(id: number): Promise<Order | null> {
    const record = await this.db.order.findUnique({ where: { id }, include: orderInclude });
    return record && inCordobas(this.db, record);
  }

  async findByPaypalOrderId(paypalOrderId: string): Promise<Order | null> {
    const record = await this.db.order.findUnique({ where: { paypalOrderId }, include: orderInclude });
    return record && inCordobas(this.db, record);
  }

  async list(filter: OrderFilter, page: PageRequest): Promise<Page<OrderListItem>> {
    const where = toWhere(filter);
    const [records, total] = await Promise.all([
      this.db.order.findMany({
        where,
        include: listInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: skip(page),
        take: page.limit,
      }),
      this.db.order.count({ where }),
    ]);
    return { items: records.map(toListItem), total, page: page.page, limit: page.limit };
  }

  async countByStatus(): Promise<Record<OrderStatus, number>> {
    const groups = await this.db.order.groupBy({ by: ["status"], _count: { _all: true } });
    const counts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<OrderStatus, number>;
    for (const group of groups) counts[group.status] = group._count._all;
    return counts;
  }

  async assignCourier(assignment: CourierAssignment): Promise<Order> {
    return this.db.$transaction(async (tx) => {
      const order = await tx.order.update({ where: { id: assignment.orderId }, data: { courierId: assignment.courierId } });
      await tx.orderEvent.create({
        data: { orderId: order.id, status: order.status, note: assignment.note, actorId: assignment.actorId },
      });
      return inCordobas(tx, await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude }));
    });
  }

  transition(change: StatusChange): Promise<Order> {
    return this.db.$transaction(async (tx) => {
      // The `from` check makes two admins clicking at once safe: only one wins.
      const updated = await tx.order.updateMany({
        where: { id: change.orderId, status: change.from },
        data: { status: change.to, ...(change.paidAt ? { paidAt: change.paidAt } : {}) },
      });
      if (updated.count === 0) throw new ConflictError("The order was changed by someone else. Reload it and try again");

      if (change.restock) {
        const items = await tx.orderItem.findMany({
          where: { orderId: change.orderId },
          select: { productId: true, sizeId: true, quantity: true },
        });
        for (const item of items) {
          if (item.sizeId !== null) {
            await tx.size.update({ where: { id: item.sizeId }, data: { stock: { increment: item.quantity } } });
          }
        }
        await syncProductStatuses(tx, items.map((item) => item.productId));
      }

      if (change.invoice) {
        const order = await tx.order.findUniqueOrThrow({ where: { id: change.orderId }, select: { total: true } });
        await createInvoice(tx, change.orderId, change.invoice, order.total);
      }

      await tx.orderEvent.create({
        data: { orderId: change.orderId, status: change.to, note: change.note, actorId: change.actorId },
      });

      return inCordobas(tx, await tx.order.findUniqueOrThrow({ where: { id: change.orderId }, include: orderInclude }));
    });
  }
}

/** Takes the ordered units out of stock. Returns warnings for lines that could not be covered. */
async function takeStock(tx: Prisma.TransactionClient, draft: OrderDraft): Promise<string[]> {
  const warnings: string[] = [];
  for (const line of draft.lines) {
    if (line.sizeId === null) continue;

    // Atomic: the stock check and the decrement happen in one statement, so two buyers cannot both win the last unit.
    const taken = await tx.size.updateMany({
      where: { id: line.sizeId, stock: { gte: line.quantity } },
      data: { stock: { decrement: line.quantity } },
    });
    if (taken.count === 1) continue;

    if (draft.stockPolicy === "strict") {
      throw new BusinessRuleError(`Not enough stock of ${line.productName}. Review your cart and try again`);
    }
    await tx.size.update({ where: { id: line.sizeId }, data: { stock: 0 } });
    warnings.push(`Stock ran out for ${line.productName} before payment was recorded: check availability`);
  }
  return warnings;
}
