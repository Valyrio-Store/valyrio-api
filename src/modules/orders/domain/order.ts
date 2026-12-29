export type OrderStatus =
  | "pending_payment"
  | "confirmed"
  | "preparing"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type PaymentMethod = "paypal" | "whatsapp";

export const ORDER_STATUSES: OrderStatus[] = [
  "pending_payment",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

/** Orders that count as sales: paid and not cancelled. */
export const PAID_STATUSES: OrderStatus[] = ["confirmed", "preparing", "out_for_delivery", "delivered"];

export interface Delivery {
  address: string | null;
  phone: string | null;
  notes: string | null;
}

/** What the customer sends at checkout: where to deliver and in which zone (which sets the fee). */
export interface CheckoutDelivery extends Delivery {
  zoneId: number;
}

/** Delivery fee and zone, frozen when the order was placed. */
export interface OrderShipping {
  zone: string | null;
  carrier: string | null;
  /** Córdobas, already included in the order total. */
  amountNio: number;
  /** The carrier (Cargo Trans) is paid by the customer on arrival; nothing was added to the total. */
  toBeArranged: boolean;
}

/** Gift card written by hand, with the fee charged for it. */
export interface OrderDedication {
  message: string;
  /** Córdobas, already included in the order total. */
  amountNio: number;
}

export interface OrderCustomer {
  id: number;
  name: string;
  email: string;
}

export interface OrderCourier {
  id: number;
  name: string;
  phone: string | null;
}

export interface OrderLine {
  id: number;
  productId: number;
  productName: string;
  size: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  imageUrl: string | null;
}

export interface TimelineEntry {
  status: OrderStatus;
  note: string | null;
  /** Who made the change; null when the system did. */
  actor: string | null;
  createdAt: Date;
}

export interface Order {
  id: number;
  code: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  /** Amount charged, in `currency`. */
  total: number;
  currency: string;
  /** Total in córdobas, whatever the payment currency was. */
  totalNio: number;
  exchangeRate: number | null;
  delivery: Delivery;
  shipping: OrderShipping;
  /** Null when the order has no dedication card. */
  dedication: OrderDedication | null;
  payerEmail: string | null;
  payerName: string | null;
  paidAt: Date | null;
  createdAt: Date;
  invoiceId: number | null;
  /** A paid PayPal order was cancelled: the money must be refunded in PayPal. */
  refundPending: boolean;
  /** Statuses the order can move to next. */
  nextStatuses: OrderStatus[];
  customer: OrderCustomer;
  courier: OrderCourier | null;
  items: OrderLine[];
  timeline: TimelineEntry[];
}

export interface OrderListItem {
  id: number;
  code: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  total: number;
  currency: string;
  totalNio: number;
  itemCount: number;
  products: string[];
  customer: OrderCustomer;
  courier: OrderCourier | null;
  /** Where to deliver it. Couriers work from this list. */
  deliveryAddress: string | null;
  /** The order carries a dedication card to write by hand. */
  hasDedication: boolean;
  invoiceId: number | null;
  createdAt: Date;
}

/** The number customers and admins quote: `VAL-000123`. */
export const orderCode = (id: number): string => `VAL-${String(id).padStart(6, "0")}`;
