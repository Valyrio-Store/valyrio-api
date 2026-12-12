import { Delivery } from "../../orders/domain/order";

/** One purchased line, priced in córdobas (catalog) and in dollars (what PayPal charges). */
export interface PaymentLine {
  productId: number;
  productName: string;
  sizeId: number | null;
  sizeName: string | null;
  quantity: number;
  unitPriceNio: number;
  subtotalNio: number;
  unitPriceUsd: number;
  subtotalUsd: number;
}

/** What the customer approved in PayPal. Frozen when the payment is created. */
export interface PaymentSnapshot {
  lines: PaymentLine[];
  delivery: Delivery;
  totalNio: number;
}

export interface PaymentRecord {
  id: number;
  paypalOrderId: string;
  userId: number;
  status: "created" | "captured";
  /** USD that PayPal must charge. */
  amountUsd: number;
  exchangeRate: number;
  snapshot: PaymentSnapshot;
}

export interface GatewayItem {
  name: string;
  description: string;
  sku: string;
  quantity: number;
  unitAmountUsd: number;
}

export interface GatewayOrder {
  id: string;
  status: string;
}

export interface CapturedPayment {
  paypalOrderId: string;
  status: string;
  amountUsd: number;
  currency: string;
  payerEmail: string | null;
  payerName: string | null;
  /** How it was paid, as shown on the invoice. */
  paymentMethodLabel: "Tarjeta" | "PayPal" | "Desconocido";
}
