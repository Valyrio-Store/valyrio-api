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
  /** Absent in payments created before delivery zones existed. */
  shipping?: { zoneId: number; zoneName: string; carrier: string; amountNio: number; amountUsd: number };
  /** Dedication card; absent when the customer did not add one. */
  dedication?: { message: string; amountNio: number; amountUsd: number };
  /** Items, delivery and dedication. */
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

/** Delivery fee sent to PayPal next to the items. */
export interface GatewayShipping {
  amountUsd: number;
}

/** Dedication fee sent to PayPal as handling. */
export interface GatewayHandling {
  amountUsd: number;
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
