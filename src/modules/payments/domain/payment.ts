export interface CheckoutLine {
  productId: number;
  sizeId: number | null;
  name: string;
  description: string;
  quantity: number;
  /** Unit price in the store currency (NIO). */
  unitPrice: number;
}

export interface CheckoutCart {
  cartId: number;
  lines: CheckoutLine[];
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
  payerPhone: string | null;
  shippingAddress: string | null;
  paymentMethod: "Tarjeta" | "PayPal" | "Desconocido";
}

export interface PaidOrderLine {
  productId: number;
  sizeId: number | null;
  quantity: number;
  unitPriceUsd: number;
  subtotalUsd: number;
}

export interface PaidOrder {
  userId: number;
  cartId: number;
  customerName: string;
  payment: CapturedPayment;
  lines: PaidOrderLine[];
}

export interface PlacedOrder {
  orderId: number;
  invoiceId: number;
  folio: string;
}
