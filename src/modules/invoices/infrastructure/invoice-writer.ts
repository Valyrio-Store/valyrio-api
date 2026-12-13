import { Prisma } from "@prisma/client";
import { InvoiceDraft } from "../domain/invoice";

/**
 * Creates the invoice of an order inside the caller's transaction.
 * The folio comes from the order id, so it is unique without counting rows.
 */
export async function createInvoice(
  tx: Prisma.TransactionClient,
  orderId: number,
  draft: InvoiceDraft,
  total: Prisma.Decimal | number,
): Promise<number> {
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { id: true }, orderBy: { id: "asc" } });
  const invoice = await tx.invoice.create({
    data: {
      orderId,
      folio: `FACT-${new Date().getFullYear()}-${String(orderId).padStart(6, "0")}`,
      customerName: draft.customerName,
      address: draft.address,
      phone: draft.phone,
      paymentMethod: draft.paymentMethodLabel,
      total,
      items: { create: items.map((item) => ({ orderItemId: item.id })) },
    },
  });
  return invoice.id;
}
