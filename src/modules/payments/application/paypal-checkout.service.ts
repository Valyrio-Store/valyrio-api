import { SettingsService } from "../../settings/application/settings.service";
import { CustomerNotifier, noNotifications } from "../../notifications/domain/customer-notifier";
import { BusinessRuleError, ExternalServiceError, NotFoundError } from "../../../shared/domain/errors";
import { round2 } from "../../../shared/domain/money";
import { CheckoutPlanner } from "../../orders/application/checkout-planner";
import { CheckoutDelivery, Order } from "../../orders/domain/order";
import { OrderRepository } from "../../orders/domain/order.repository";
import { CapturedPayment, GatewayOrder, PaymentLine, PaymentRecord, PaymentSnapshot } from "../domain/payment";
import { PaymentGateway } from "../domain/payment-gateway";
import { PaymentRepository } from "../domain/payment.repository";

/**
 * PayPal checkout in two steps:
 *
 * 1. `createPayment` freezes the cart (items, prices, delivery data) and the
 *    exchange rate, and asks PayPal for an order for exactly that amount.
 * 2. `capturePayment` charges it and records the order from the frozen copy,
 *    never from the cart as it is by then. Only the user who created the
 *    payment can capture it, and the amount PayPal charged must match.
 */
export class PayPalCheckoutService {
  constructor(
    private readonly planner: CheckoutPlanner,
    private readonly gateway: PaymentGateway,
    private readonly payments: PaymentRepository,
    private readonly orders: OrderRepository,
    private readonly settings: SettingsService,
    private readonly notifier: CustomerNotifier = noNotifications,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createPayment(userId: number, { zoneId, ...delivery }: CheckoutDelivery, dedication?: string): Promise<GatewayOrder> {
    // Read at payment time, so the rate the admin set today is the one charged.
    const exchangeRate = await this.settings.exchangeRateNio();
    // The store can switch PayPal off from the admin panel; the server refuses new payments too.
    if (!(await this.settings.paypalEnabled())) throw new BusinessRuleError("El pago con PayPal está desactivado. Paga por WhatsApp.");
    const plan = await this.planner.plan(userId, zoneId, dedication);

    // PayPal needs each unit price in whole cents, and the sum of the items must equal the total.
    const lines: PaymentLine[] = plan.lines.map((line) => {
      const unitPriceUsd = round2(line.unitPrice / exchangeRate);
      return {
        productId: line.productId,
        productName: line.productName,
        sizeId: line.sizeId,
        sizeName: line.sizeName,
        quantity: line.quantity,
        unitPriceNio: line.unitPrice,
        subtotalNio: line.subtotal,
        unitPriceUsd,
        subtotalUsd: round2(unitPriceUsd * line.quantity),
      };
    });
    const shippingUsd = round2(plan.shipping.amountNio / exchangeRate);
    const dedicationUsd = round2((plan.dedication?.amountNio ?? 0) / exchangeRate);
    const amountUsd = round2(lines.reduce((sum, line) => sum + line.subtotalUsd, 0) + shippingUsd + dedicationUsd);
    if (amountUsd <= 0) throw new BusinessRuleError("The order total is too low to charge");

    const order = await this.gateway.createOrder(
      plan.lines.map((planned, index) => ({
        name: planned.productName + (planned.sizeName ? ` (${planned.sizeName})` : ""),
        description: planned.description.slice(0, 127),
        sku: `PROD-${planned.productId}`,
        quantity: planned.quantity,
        unitAmountUsd: lines[index].unitPriceUsd,
      })),
      { amountUsd: shippingUsd },
      { amountUsd: dedicationUsd },
    );

    const snapshot: PaymentSnapshot = {
      lines,
      delivery,
      shipping: {
        zoneId: plan.shipping.zoneId,
        zoneName: plan.shipping.zoneName,
        carrier: plan.shipping.carrier,
        amountNio: plan.shipping.amountNio,
        amountUsd: shippingUsd,
      },
      ...(plan.dedication ? { dedication: { ...plan.dedication, amountUsd: dedicationUsd } } : {}),
      totalNio: plan.totalNio,
    };
    await this.payments.create({
      paypalOrderId: order.id,
      userId,
      amountUsd,
      exchangeRate,
      snapshot,
    });
    return order;
  }

  async capturePayment(userId: number, paypalOrderId: string): Promise<Order> {
    const payment = await this.payments.findByPaypalOrderId(paypalOrderId);
    // Someone else's payment is reported as missing so ids cannot be probed.
    if (!payment || payment.userId !== userId) throw new NotFoundError("Payment");

    // A repeated request (double click, retry after a timeout) returns the order already recorded.
    const existing = await this.orders.findByPaypalOrderId(paypalOrderId);
    if (existing) return existing;

    const captured = await this.gateway.captureOrder(paypalOrderId);
    this.assertSameAmount(payment, captured);

    const order = await this.orders.place({
      userId,
      paymentMethod: "paypal",
      status: "confirmed",
      currency: captured.currency,
      total: captured.amountUsd,
      totalNio: payment.snapshot.totalNio,
      exchangeRate: payment.exchangeRate,
      lines: payment.snapshot.lines.map((line) => ({
        productId: line.productId,
        productName: line.productName,
        sizeId: line.sizeId,
        quantity: line.quantity,
        unitPrice: line.unitPriceUsd,
        subtotal: line.subtotalUsd,
      })),
      delivery: payment.snapshot.delivery,
      shipping: {
        zoneId: payment.snapshot.shipping?.zoneId ?? null,
        zoneName: payment.snapshot.shipping?.zoneName ?? null,
        carrier: payment.snapshot.shipping?.carrier ?? null,
        amountNio: payment.snapshot.shipping?.amountNio ?? 0,
      },
      dedication: payment.snapshot.dedication ? { message: payment.snapshot.dedication.message, amountNio: payment.snapshot.dedication.amountNio } : null,
      payer: { email: captured.payerEmail, name: captured.payerName },
      paypalOrderId,
      paidAt: this.now(),
      invoice: {
        customerName: captured.payerName ?? "Cliente",
        paymentMethodLabel: captured.paymentMethodLabel,
        address: payment.snapshot.delivery.address,
        phone: payment.snapshot.delivery.phone,
      },
      // The customer already paid, so the order is recorded even if the last unit just sold.
      stockPolicy: "clamp",
      note: `Paid with ${captured.paymentMethodLabel} (PayPal order ${paypalOrderId})`,
    });

    await this.payments.markCaptured(paypalOrderId, this.now());
    void this.notifier.orderPlaced(order, null);
    return order;
  }

  private assertSameAmount(payment: PaymentRecord, captured: CapturedPayment): void {
    if (captured.currency !== "USD" || Math.round(captured.amountUsd * 100) !== Math.round(payment.amountUsd * 100)) {
      // The money moved but does not match what the customer approved: do not record a wrong order.
      console.error(
        `PayPal amount mismatch for ${payment.paypalOrderId}: expected USD ${payment.amountUsd}, got ${captured.currency} ${captured.amountUsd}`,
      );
      throw new ExternalServiceError("The amount charged by PayPal does not match the order. Contact the store");
    }
  }
}
