import { Prisma, PrismaClient } from "@prisma/client";
import { Invoice } from "../domain/invoice";
import { InvoiceRepository } from "../domain/invoice.repository";

const invoiceInclude = {
  order: { select: { userId: true, currency: true, totalNio: true, exchangeRate: true, shippingNio: true, shippingZoneName: true, dedicationMessage: true, dedicationNio: true } },
  items: {
    orderBy: { id: "asc" },
    include: {
      orderItem: {
        include: {
          size: { select: { name: true } },
          product: {
            select: { name: true, description: true, images: { orderBy: { id: "asc" }, take: 2 } },
          },
        },
      },
    },
  },
} satisfies Prisma.InvoiceInclude;

type InvoiceRecord = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

/**
 * Invoices are always shown in córdobas. PayPal orders store product prices in US$, so they are
 * converted with the rate saved on the order; the total comes from the córdobas total of the order.
 */
const nioOf = (record: InvoiceRecord, usd: number): number => {
  const rate = record.order.exchangeRate?.toNumber();
  if (record.paymentMethod !== "paypal" || !rate) return usd;
  return Math.round(usd * rate * 100) / 100;
};

const toInvoice = (record: InvoiceRecord): Invoice => ({
  id: record.id,
  folio: record.folio,
  orderId: record.orderId,
  issuedAt: record.issuedAt,
  customerName: record.customerName,
  address: record.address,
  phone: record.phone,
  paymentMethod: record.paymentMethod,
  total: record.paymentMethod === "paypal" ? record.order.totalNio.toNumber() : record.total.toNumber(),
  totalUsd: record.paymentMethod === "paypal" ? record.total.toNumber() : null,
  exchangeRate: record.paymentMethod === "paypal" ? (record.order.exchangeRate?.toNumber() ?? null) : null,
  currency: "NIO",
  shipping: { zone: record.order.shippingZoneName, amount: record.order.shippingNio.toNumber() },
  dedication: record.order.dedicationMessage ? { message: record.order.dedicationMessage, amount: record.order.dedicationNio.toNumber() } : null,
  items: record.items.map(({ id, orderItem }) => ({
    id,
    orderItemId: orderItem.id,
    productId: orderItem.productId,
    productName: orderItem.product.name,
    description: orderItem.product.description,
    size: orderItem.size?.name ?? null,
    quantity: orderItem.quantity,
    unitPrice: nioOf(record, orderItem.unitPrice.toNumber()),
    subtotal: nioOf(record, orderItem.subtotal.toNumber()),
    imageUrl: orderItem.product.images[0]?.url ?? null,
    hoverImageUrl: orderItem.product.images[1]?.url ?? null,
  })),
});

export class PrismaInvoiceRepository implements InvoiceRepository {
  constructor(private readonly db: PrismaClient) {}

  async listByUser(userId: number): Promise<Invoice[]> {
    const records = await this.db.invoice.findMany({
      where: { order: { userId } },
      include: invoiceInclude,
      orderBy: { issuedAt: "desc" },
    });
    return records.map(toInvoice);
  }

  async findById(id: number): Promise<{ invoice: Invoice; ownerId: number } | null> {
    const record = await this.db.invoice.findUnique({ where: { id }, include: invoiceInclude });
    return record && { invoice: toInvoice(record), ownerId: record.order.userId };
  }
}
