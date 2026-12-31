export interface InvoiceLine {
  id: number;
  orderItemId: number;
  productId: number;
  productName: string;
  description: string;
  size: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  imageUrl: string | null;
  hoverImageUrl: string | null;
}

export interface Invoice {
  id: number;
  folio: string;
  orderId: number;
  issuedAt: Date;
  customerName: string;
  address: string | null;
  phone: string | null;
  paymentMethod: string | null;
  total: number;
  /** PayPal invoices: the US$ amount charged and the córdobas-per-dollar rate used. Null otherwise. */
  totalUsd: number | null;
  exchangeRate: number | null;
  /** Currency of every amount on the invoice: NIO or USD. */
  currency: string;
  /** Shipping charged on the order (0 when free or none). */
  shipping: { zone: string | null; amount: number };
  /** Hand-written dedication added to the order, if any. */
  dedication: { message: string; amount: number } | null;
  items: InvoiceLine[];
}

/** What is needed to issue the invoice of an order. */
export interface InvoiceDraft {
  customerName: string;
  /** How the customer paid, as printed on the invoice. */
  paymentMethodLabel: string;
  address: string | null;
  phone: string | null;
}
