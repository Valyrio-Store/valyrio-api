import { Prisma, PrismaClient } from "@prisma/client";
import { Invoice } from "../domain/invoice";
import { InvoiceRepository } from "../domain/invoice.repository";
import { PaymentSnapshot } from "../../payments/domain/payment";

const invoiceInclude = {
  order: { select: { userId: true, paymentMethod: true, paypalOrderId: true, currency: true, totalNio: true, exchangeRate: true, shippingNio: true, shippingZoneName: true, dedicationMessage: true, dedicationNio: true } },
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
 * Invoices are always shown in córdobas. PayPal orders store product prices in US$, so the original
 * córdobas prices are taken from the payment snapshot; converting back with the rate is only the
 * fallback, because it can be off by a few centavos (C$ 1,200 would read C$ 1,199.91).
 *
 * The check uses the order: the invoice's own payment method is a label ("PayPal", "Tarjeta").
 */
const isPayPal = (record: InvoiceRecord): boolean => record.order.paymentMethod === "paypal";

const nioPrices = (record: InvoiceRecord, item: InvoiceRecord["items"][number]["orderItem"], snapshot?: PaymentSnapshot) => {
  const unitPrice = item.unitPrice.toNumber();
  const subtotal = item.subtotal.toNumber();
  if (!isPayPal(record)) return { unitPrice, subtotal };

  const line = snapshot?.lines.find((l) => l.productId === item.productId && (l.sizeId ?? null) === (item.sizeId ?? null));
  if (line) return { unitPrice: line.unitPriceNio, subtotal: line.subtotalNio };

  const rate = record.order.exchangeRate?.toNumber() ?? 1;
  const convert = (usd: number) => Math.round(usd * rate * 100) / 100;
  return { unitPrice: convert(unitPrice), subtotal: convert(subtotal) };
};

const toInvoice = (record: InvoiceRecord, snapshot?: PaymentSnapshot): Invoice => ({
  id: record.id,
  folio: record.folio,
  orderId: record.orderId,
  issuedAt: record.issuedAt,
  customerName: record.customerName,
  address: record.address,
  phone: record.phone,
  paymentMethod: record.paymentMethod,
  total: isPayPal(record) ? record.order.totalNio.toNumber() : record.total.toNumber(),
  totalUsd: isPayPal(record) ? record.total.toNumber() : null,
  exchangeRate: isPayPal(record) ? (record.order.exchangeRate?.toNumber() ?? null) : null,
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
    ...nioPrices(record, orderItem, snapshot),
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
    const snapshots = await this.snapshotsOf(records);
    return records.map((record) => toInvoice(record, snapshots.get(record.order.paypalOrderId ?? "")));
  }

  async findById(id: number): Promise<{ invoice: Invoice; ownerId: number } | null> {
    const record = await this.db.invoice.findUnique({ where: { id }, include: invoiceInclude });
    if (!record) return null;
    const snapshots = await this.snapshotsOf([record]);
    return { invoice: toInvoice(record, snapshots.get(record.order.paypalOrderId ?? "")), ownerId: record.order.userId };
  }

  /** The payment snapshots of the PayPal orders among these invoices, by PayPal order id. */
  private async snapshotsOf(records: InvoiceRecord[]): Promise<Map<string, PaymentSnapshot>> {
    const ids = records.filter(isPayPal).flatMap((record) => record.order.paypalOrderId ?? []);
    if (ids.length === 0) return new Map();
    const payments = await this.db.payment.findMany({
      where: { paypalOrderId: { in: ids } },
      select: { paypalOrderId: true, snapshot: true },
    });
    return new Map(payments.map((payment) => [payment.paypalOrderId, payment.snapshot as unknown as PaymentSnapshot]));
  }
}
