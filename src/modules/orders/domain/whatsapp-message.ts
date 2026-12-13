import { Delivery, OrderLine } from "./order";

const money = (amount: number, currency: string): string =>
  `${currency === "NIO" ? "C$" : currency} ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface MessageInput {
  storeName: string;
  code: string;
  items: Pick<OrderLine, "productName" | "size" | "quantity" | "subtotal">[];
  total: number;
  currency: string;
  delivery: Delivery;
}

/** The text the customer sends to the store on WhatsApp to arrange payment. */
export function buildWhatsAppMessage(input: MessageInput): string {
  const lines = input.items.map(
    (item) =>
      `• ${item.quantity} x ${item.productName}${item.size ? ` (${item.size})` : ""} — ${money(item.subtotal, input.currency)}`,
  );
  return [
    `Hola ${input.storeName}! Quiero confirmar mi pedido ${input.code}.`,
    "",
    ...lines,
    "",
    `Total: ${money(input.total, input.currency)}`,
    ...(input.delivery.address ? [`Entrega: ${input.delivery.address}`] : []),
    ...(input.delivery.phone ? [`Teléfono: ${input.delivery.phone}`] : []),
    ...(input.delivery.notes ? [`Notas: ${input.delivery.notes}`] : []),
  ].join("\n");
}

export const buildWhatsAppUrl = (phoneNumber: string, message: string): string =>
  `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
