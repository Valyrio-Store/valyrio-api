import { InvoiceDraft } from "../../invoices/domain/invoice";
import { Page, PageRequest } from "../../../shared/application/pagination";
import { Delivery, Order, OrderListItem, OrderStatus, PaymentMethod } from "./order";

export interface OrderFilter {
  userId?: number;
  courierId?: number;
  /** Several statuses at once, e.g. everything a courier still has to do. */
  statuses?: OrderStatus[];
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  /** Inclusive start. */
  from?: Date;
  /** Exclusive end. */
  until?: Date;
  /** Only orders with (true) or without (false) a dedication card. */
  dedication?: boolean;
}

export interface DraftLine {
  productId: number;
  productName: string;
  sizeId: number | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface OrderDraft {
  userId: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  currency: string;
  total: number;
  totalNio: number;
  exchangeRate: number | null;
  lines: DraftLine[];
  delivery: Delivery;
  /** Zone and fee in córdobas, already part of `total`. */
  shipping: { zoneId: number | null; zoneName: string | null; carrier: string | null; amountNio: number };
  /** Card text and fee in córdobas, already part of `total`. Null when there is none. */
  dedication: { message: string; amountNio: number } | null;
  payer?: { email: string | null; name: string | null };
  /** Makes placing idempotent: the same PayPal order never creates two orders. */
  paypalOrderId?: string;
  paidAt?: Date;
  /** Issued right away for orders that are already paid. */
  invoice?: InvoiceDraft;
  /**
   * `strict` refuses the order when stock ran out (nothing was charged yet).
   * `clamp` records it anyway and never goes below zero (the customer already paid).
   */
  stockPolicy: "strict" | "clamp";
  note: string;
}

export interface StatusChange {
  orderId: number;
  from: OrderStatus;
  to: OrderStatus;
  note: string | null;
  actorId: number | null;
  paidAt?: Date;
  restock?: boolean;
  invoice?: InvoiceDraft;
}

export interface CourierAssignment {
  orderId: number;
  courierId: number | null;
  actorId: number;
  note: string;
}

/** Answers whether an account can be given deliveries. Keeps the orders module out of the users tables. */
export interface CourierDirectory {
  isActiveCourier(userId: number): Promise<boolean>;
}

export interface OrderRepository {
  /** Atomically stores the order, takes the stock, issues the invoice if paid and empties the cart. */
  place(draft: OrderDraft): Promise<Order>;
  findById(id: number): Promise<Order | null>;
  findByPaypalOrderId(paypalOrderId: string): Promise<Order | null>;
  list(filter: OrderFilter, page: PageRequest): Promise<Page<OrderListItem>>;
  countByStatus(): Promise<Record<OrderStatus, number>>;
  /** Fails with a conflict when the order is no longer in `change.from`. */
  transition(change: StatusChange): Promise<Order>;
  /** Sets or clears the courier and records it in the timeline without changing the status. */
  assignCourier(assignment: CourierAssignment): Promise<Order>;
}
