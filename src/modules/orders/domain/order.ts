export interface OrderSummary {
  id: number;
  paypalOrderId: string;
  invoiceId: number | null;
  customerName: string;
  products: string[];
  itemCount: number;
  status: string;
  total: number;
  currency: string | null;
  createdAt: Date;
}

export interface OrderLine {
  id: number;
  productId: number;
  productName: string;
  size: string | null;
  quantity: number;
  unitPriceUsd: number;
  subtotalUsd: number;
}

export interface OrderDetail {
  id: number;
  paypalOrderId: string;
  invoiceId: number | null;
  status: string;
  total: number;
  currency: string | null;
  payerEmail: string | null;
  payerName: string | null;
  createdAt: Date;
  items: OrderLine[];
}
