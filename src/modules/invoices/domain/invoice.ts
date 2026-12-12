export interface InvoiceLine {
  id: number;
  orderItemId: number;
  productId: number;
  productName: string;
  description: string;
  size: string | null;
  quantity: number;
  unitPriceUsd: number;
  subtotalUsd: number;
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
  items: InvoiceLine[];
}
