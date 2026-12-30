import { Page, PageRequest } from "../../../shared/application/pagination";
import { AuthUser, isAdmin } from "../../../shared/domain/auth-user";
import { BusinessRuleError, ConflictError, ForbiddenError, NotFoundError } from "../../../shared/domain/errors";
import { addDays, parseLocalDate } from "../../../shared/domain/store-time";
import { CheckoutDelivery, Order, OrderListItem, OrderStatus, PaymentMethod } from "../domain/order";
import { canTransition } from "../domain/order-status";
import { CourierDirectory, OrderFilter, OrderRepository, StatusChange } from "../domain/order.repository";
import { buildWhatsAppMessage, buildWhatsAppUrl } from "../domain/whatsapp-message";
import { CheckoutPlanner } from "./checkout-planner";
import { CustomerNotifier, noNotifications } from "../../notifications/domain/customer-notifier";

export interface OrderServiceConfig {
  storeName: string;
  whatsappNumber: string;
  timeZone: string;
}

export interface ListOrdersQuery {
  userId?: number;
  courierId?: number;
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  /** `YYYY-MM-DD`, in the store's time zone. */
  from?: string;
  /** `YYYY-MM-DD`, inclusive. */
  to?: string;
  /** Only orders with (true) or without (false) a dedication card. */
  dedication?: boolean;
}

export interface PlacedWhatsAppOrder {
  order: Order;
  /** Opens WhatsApp with the order already written. */
  whatsappUrl: string;
}

/** What a courier still has to do: paid orders not yet delivered. */
const ACTIVE_DELIVERY_STATUSES: OrderStatus[] = ["confirmed", "preparing", "out_for_delivery"];
const COURIER_STATUSES: OrderStatus[] = ["out_for_delivery", "delivered"];

export class OrderService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly planner: CheckoutPlanner,
    private readonly config: OrderServiceConfig,
    private readonly couriers: CourierDirectory,
    private readonly notifier: CustomerNotifier = noNotifications,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Creates the order from the cart and leaves it waiting for payment.
   * The customer then sends it to the store on WhatsApp and an admin confirms
   * the payment, which issues the invoice.
   */
  quoteShipping(userId: number, zoneId: number) {
    return this.planner.quoteShipping(userId, zoneId);
  }

  async placeWhatsAppOrder(userId: number, { zoneId, ...delivery }: CheckoutDelivery, dedication?: string): Promise<PlacedWhatsAppOrder> {
    const plan = await this.planner.plan(userId, zoneId, dedication);

    const order = await this.orders.place({
      userId,
      paymentMethod: "whatsapp",
      status: "pending_payment",
      currency: "NIO",
      total: plan.totalNio,
      totalNio: plan.totalNio,
      exchangeRate: null,
      lines: plan.lines.map((line) => ({
        productId: line.productId,
        productName: line.productName,
        sizeId: line.sizeId,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        subtotal: line.subtotal,
      })),
      delivery,
      shipping: { zoneId: plan.shipping.zoneId, zoneName: plan.shipping.zoneName, carrier: plan.shipping.carrier, amountNio: plan.shipping.amountNio },
      dedication: plan.dedication,
      stockPolicy: "strict",
      note: "Order placed. Waiting for payment confirmation on WhatsApp",
    });

    const message = buildWhatsAppMessage({
      storeName: this.config.storeName,
      code: order.code,
      items: order.items,
      total: order.total,
      currency: order.currency,
      delivery,
      shipping: order.shipping,
      dedication: order.dedication ?? undefined,
    });
    const whatsappUrl = buildWhatsAppUrl(this.config.whatsappNumber, message);
    void this.notifier.orderPlaced(order, whatsappUrl);
    return { order, whatsappUrl };
  }

  /** Admin view: every order, newest first, filtered by user, status, payment method and dates. */
  listAll(query: ListOrdersQuery, page: PageRequest): Promise<Page<OrderListItem>> {
    return this.orders.list(this.toFilter(query), page);
  }

  listMine(userId: number, query: ListOrdersQuery, page: PageRequest): Promise<Page<OrderListItem>> {
    return this.orders.list({ ...this.toFilter(query), userId }, page);
  }

  /** A courier's work list: the orders assigned to them, by default the ones still to deliver. */
  listDeliveries(courierId: number, query: ListOrdersQuery, page: PageRequest): Promise<Page<OrderListItem>> {
    const filter = { ...this.toFilter(query), courierId };
    return this.orders.list(query.status ? filter : { ...filter, statuses: ACTIVE_DELIVERY_STATUSES }, page);
  }

  /**
   * Admin picks who delivers an order (or clears it with `null`). The change is
   * written in the timeline so the customer can see who is bringing the order.
   */
  async assignCourier(admin: AuthUser, orderId: number, courierId: number | null): Promise<Order> {
    const order = await this.orders.findById(orderId);
    if (!order) throw new NotFoundError("Order");
    if (order.status === "delivered" || order.status === "cancelled") {
      throw new ConflictError(`An order that is ${order.status} cannot get a courier`);
    }
    if (courierId !== null && !(await this.couriers.isActiveCourier(courierId))) {
      throw new BusinessRuleError("The user is not an active courier");
    }
    return this.orders.assignCourier({
      orderId,
      courierId,
      actorId: admin.id,
      note: courierId === null ? "Courier removed" : "Courier assigned",
    });
  }

  countByStatus(): Promise<Record<OrderStatus, number>> {
    return this.orders.countByStatus();
  }

  async get(requester: AuthUser, id: number): Promise<Order> {
    const order = await this.orders.findById(id);
    // Someone else's order is reported as missing so ids cannot be probed.
    const allowed = isAdmin(requester) || order?.customer.id === requester.id || order?.courier?.id === requester.id;
    if (!order || !allowed) throw new NotFoundError("Order");
    return order;
  }

  /**
   * Admins move orders along. A customer may only cancel their own order
   * while it is still waiting for payment.
   */
  async changeStatus(requester: AuthUser, id: number, to: OrderStatus, note?: string): Promise<Order> {
    const order = await this.get(requester, id);

    if (!isAdmin(requester)) {
      const isCourier = order.courier?.id === requester.id;
      const customerCancels = !isCourier && to === "cancelled" && order.status === "pending_payment";
      const courierDelivers = isCourier && COURIER_STATUSES.includes(to);
      if (!customerCancels && !courierDelivers) {
        throw new ForbiddenError(
          isCourier
            ? "A courier can only mark an order as out for delivery or delivered"
            : "You can only cancel an order that is waiting for payment",
        );
      }
    }
    if (!canTransition(order.status, to)) {
      throw new ConflictError(`An order that is ${order.status} cannot move to ${to}`);
    }

    const change: StatusChange = {
      orderId: id,
      from: order.status,
      to,
      note: note?.trim() || null,
      actorId: requester.id,
    };

    if (to === "confirmed") {
      change.paidAt = this.now();
      change.invoice = {
        customerName: order.customer.name,
        paymentMethodLabel: "WhatsApp",
        address: order.delivery.address,
        phone: order.delivery.phone,
      };
    }
    if (to === "cancelled") {
      change.restock = true;
      if (!change.note && order.paymentMethod === "paypal" && order.paidAt) {
        change.note = "Paid with PayPal: refund the customer from the PayPal dashboard";
      }
    }
    const updated = await this.orders.transition(change);
    void this.notifier.orderStatusChanged(updated);
    return updated;
  }

  private toFilter(query: ListOrdersQuery): OrderFilter {
    const { timeZone } = this.config;
    return {
      userId: query.userId,
      status: query.status,
      paymentMethod: query.paymentMethod,
      dedication: query.dedication,
      from: query.from ? parseLocalDate(query.from, timeZone) : undefined,
      until: query.to ? addDays(parseLocalDate(query.to, timeZone), 1) : undefined,
    };
  }
}
