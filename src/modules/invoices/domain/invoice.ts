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
  /** Currency of every amount on the invoice: NIO or USD. */
  currency: string;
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
