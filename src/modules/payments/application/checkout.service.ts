import { BusinessRuleError, ForbiddenError, NotFoundError } from "../../../shared/domain/errors";
import { CheckoutRepository } from "../domain/checkout.repository";
import { GatewayItem, GatewayOrder, PlacedOrder } from "../domain/payment";
import { PaymentGateway } from "../domain/payment-gateway";
import { ProductRepository } from "../../products/domain/product.repository";
import { UserRepository } from "../../users/domain/user.repository";

const round2 = (value: number): number => Math.round(value * 100) / 100;

export class CheckoutService {
  constructor(
    private readonly checkout: CheckoutRepository,
    private readonly gateway: PaymentGateway,
    private readonly products: ProductRepository,
    private readonly users: UserRepository,
    /** Córdobas per US dollar. */
    private readonly exchangeRate: number,
  ) {}

  /** Creates the PayPal order for what is currently in the user's cart. */
  async createPayment(userId: number): Promise<GatewayOrder> {
    const cart = await this.checkout.findCart(userId);
    if (!cart || cart.lines.length === 0) throw new BusinessRuleError("The cart is empty");

    await this.assertInStock(cart.lines);
    return this.gateway.createOrder(cart.lines.map((line) => this.toGatewayItem(line)));
  }

  /** Captures an approved PayPal order and turns the cart into an order with its invoice. */
  async capturePayment(userId: number, paypalOrderId: string): Promise<PlacedOrder> {
    // A repeated request (double click, retry) must not charge or record twice.
    const existing = await this.checkout.findPlacedOrder(paypalOrderId);
    if (existing) {
      if (existing.userId !== userId) throw new ForbiddenError();
      return { orderId: existing.orderId, invoiceId: existing.invoiceId, folio: existing.folio };
    }

    const cart = await this.checkout.findCart(userId);
    if (!cart || cart.lines.length === 0) throw new BusinessRuleError("The cart is empty");

    const payment = await this.gateway.captureOrder(paypalOrderId);

    const profile = await this.users.findProfile(userId);
    const fullName = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");

    return this.checkout.recordPaidOrder({
      userId,
      cartId: cart.cartId,
      customerName: fullName || profile?.email || "Cliente",
      payment,
      lines: cart.lines.map((line) => {
        const unitPriceUsd = this.toUsd(line.unitPrice);
        return {
          productId: line.productId,
          sizeId: line.sizeId,
          quantity: line.quantity,
          unitPriceUsd,
          subtotalUsd: round2(unitPriceUsd * line.quantity),
        };
      }),
    });
  }

  private toUsd(amountNio: number): number {
    return round2(amountNio / this.exchangeRate);
  }

  private toGatewayItem(line: { productId: number; name: string; description: string; quantity: number; unitPrice: number }): GatewayItem {
    return {
      name: line.name,
      description: line.description.slice(0, 127),
      sku: `PROD-${line.productId}`,
      quantity: line.quantity,
      unitAmountUsd: this.toUsd(line.unitPrice),
    };
  }

  private async assertInStock(lines: { productId: number; sizeId: number | null; quantity: number }[]): Promise<void> {
    for (const line of lines) {
      const product = await this.products.findById(line.productId);
      if (!product) throw new NotFoundError("Product");
      if (product.status === "sold_out") throw new BusinessRuleError(`${product.name} is sold out`);
      const size = product.sizes.find((candidate) => candidate.id === line.sizeId);
      if (size && size.stock < line.quantity) {
        throw new BusinessRuleError(`Only ${size.stock} units left of ${product.name} (${size.name})`);
      }
    }
  }
}
