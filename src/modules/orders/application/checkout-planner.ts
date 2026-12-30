import { BusinessRuleError, NotFoundError } from "../../../shared/domain/errors";
import { round2 } from "../../../shared/domain/money";
import { CartRepository } from "../../cart/domain/cart.repository";
import { isPurchasable } from "../../products/domain/product";
import { SettingsService } from "../../settings/application/settings.service";
import { ShippingService } from "../../shipping/application/shipping.service";
import { ShippingQuote } from "../../shipping/domain/shipping-zone";
import { ProductRepository } from "../../products/domain/product.repository";

export interface PlannedLine {
  productId: number;
  productName: string;
  description: string;
  sizeId: number | null;
  sizeName: string | null;
  quantity: number;
  /** Catalog price, in córdobas. */
  unitPrice: number;
  subtotal: number;
}

export interface CheckoutPlan {
  lines: PlannedLine[];
  /** Delivery fee of the chosen zone. */
  shipping: ShippingQuote;
  /** Dedication card text and the fee for it; null when the customer did not ask for one. */
  dedication: { message: string; amountNio: number } | null;
  /** Items, delivery and dedication, in córdobas. */
  totalNio: number;
}

/**
 * Turns the user's cart into what will be bought, checking that every line is
 * still on sale and in stock. Shared by the WhatsApp and PayPal checkouts so
 * both apply exactly the same rules.
 */
export class CheckoutPlanner {
  constructor(
    private readonly carts: CartRepository,
    private readonly products: ProductRepository,
    private readonly shipping: ShippingService,
    private readonly settings: SettingsService,
  ) {}

  /** Shipping for the customer's cart to a zone: what the checkout shows before paying. */
  async quoteShipping(userId: number, shippingZoneId: number): Promise<{ shipping: ShippingQuote; weightKg: number }> {
    const cart = await this.carts.findByUser(userId);
    if (!cart || cart.items.length === 0) throw new BusinessRuleError("The cart is empty");
    let weightKg = 0;
    for (const item of cart.items) {
      const product = await this.products.findById(item.productId);
      if (product) weightKg += product.weightKg * item.quantity;
    }
    await this.failIfWeightMissing(cart.items, shippingZoneId);
    const shipping = await this.shipping.quote(shippingZoneId, round2(weightKg));
    return { shipping, weightKg: round2(weightKg) };
  }

  async plan(userId: number, shippingZoneId: number, dedicationMessage?: string): Promise<CheckoutPlan> {
    const cart = await this.carts.findByUser(userId);
    if (!cart || cart.items.length === 0) throw new BusinessRuleError("The cart is empty");

    const lines: PlannedLine[] = [];
    let weightKg = 0;
    for (const item of cart.items) {
      const product = await this.products.findById(item.productId);
      if (!product || product.status === "archived") throw new NotFoundError(`Product "${item.name}"`);
      if (!isPurchasable(product)) throw new BusinessRuleError(`${product.name} is sold out`);

      const size = item.size ? product.sizes.find((candidate) => candidate.id === item.size?.id) : undefined;
      if (item.size && !size) throw new BusinessRuleError(`Size ${item.size.name} of ${product.name} is no longer offered`);
      if (size && size.stock < item.quantity) {
        throw new BusinessRuleError(`Only ${size.stock} units left of ${product.name} (${size.name})`);
      }

      weightKg += product.weightKg * item.quantity;
      lines.push({
        productId: product.id,
        productName: product.name,
        description: product.description,
        sizeId: size?.id ?? null,
        sizeName: size?.name ?? null,
        quantity: item.quantity,
        unitPrice: product.price,
        subtotal: round2(product.price * item.quantity),
      });
    }
    const itemsNio = lines.reduce((sum, line) => sum + line.subtotal, 0);
    // Cargo Trans is priced by the weight of the whole order; the other zones ignore it.
    await this.failIfWeightMissing(cart.items, shippingZoneId);
    const shipping = await this.shipping.quote(shippingZoneId, round2(weightKg));
    // The fee is read here, never taken from the request.
    const dedication = dedicationMessage ? { message: dedicationMessage, amountNio: await this.settings.dedicationFeeNio() } : null;
    return { lines, shipping, dedication, totalNio: round2(itemsNio + shipping.amountNio + (dedication?.amountNio ?? 0)) };
  }

  /** Names the product that blocks a weight-priced delivery, so the customer knows what to fix. */
  private async failIfWeightMissing(items: { productId: number }[], shippingZoneId: number): Promise<void> {
    if (!(await this.shipping.needsWeight(shippingZoneId))) return;
    for (const item of items) {
      const product = await this.products.findById(item.productId);
      if (product && product.weightKg <= 0) {
        throw new BusinessRuleError(`Falta el peso de ${product.name} para calcular el envío por Cargo Trans`);
      }
    }
  }
}
