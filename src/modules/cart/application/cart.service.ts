import { BusinessRuleError, NotFoundError, ValidationError } from "../../../shared/domain/errors";
import { isPurchasable, Product, ProductSize } from "../../products/domain/product";
import { ProductRepository } from "../../products/domain/product.repository";
import { Cart, CartItemRef } from "../domain/cart";
import { CustomerNotifier, noNotifications } from "../../notifications/domain/customer-notifier";
import { CartRepository } from "../domain/cart.repository";

export interface AddCartItemInput {
  productId: number;
  quantity: number;
  size?: string;
}

export interface UpdateCartItemInput {
  quantity: number;
  size?: string;
}

export class CartService {
  constructor(
    private readonly carts: CartRepository,
    private readonly products: ProductRepository,
    private readonly notifier: CustomerNotifier = noNotifications,
    private readonly now: () => Date = () => new Date(),
  ) {}

  ensureCart(userId: number): Promise<number> {
    return this.carts.ensureForUser(userId);
  }

  async getCart(userId: number): Promise<Cart> {
    await this.carts.ensureForUser(userId);
    return (await this.carts.findByUser(userId)) as Cart;
  }

  async addItem(userId: number, input: AddCartItemInput): Promise<Cart> {
    const cartId = await this.carts.ensureForUser(userId);
    const product = await this.getSellableProduct(input.productId);
    const size = resolveSize(product, input.size);

    const existing = await this.carts.findItemFor(cartId, product.id, size?.id ?? null);
    const quantity = (existing?.quantity ?? 0) + input.quantity;
    assertStock(size, quantity);

    if (existing) {
      await this.carts.updateItem(existing.id, { quantity, sizeId: existing.sizeId });
    } else {
      await this.carts.addItem(cartId, product.id, size?.id ?? null, input.quantity);
    }
    const cart = await this.refresh(userId, cartId);

    const line = cart.items.find((item) => item.productId === product.id && (item.size?.id ?? null) === (size?.id ?? null));
    if (line) {
      void this.notifier.cartItemAdded(userId, {
        name: line.name,
        size: line.size?.name ?? null,
        quantity: line.quantity,
        amount: line.lineTotal,
        imageUrl: line.imageUrl,
      });
    }
    return cart;
  }

  async updateItem(userId: number, itemId: number, input: UpdateCartItemInput): Promise<Cart> {
    const item = await this.getOwnItem(userId, itemId);
    const product = await this.getSellableProduct(item.productId);
    const size = input.size !== undefined ? resolveSize(product, input.size) : currentSize(product, item);

    const sizeId = size?.id ?? null;
    const duplicate = sizeId !== item.sizeId ? await this.carts.findItemFor(item.cartId, product.id, sizeId) : null;

    if (duplicate) {
      // Changing to a size already in the cart merges both lines.
      const quantity = duplicate.quantity + input.quantity;
      assertStock(size, quantity);
      await this.carts.updateItem(duplicate.id, { quantity, sizeId });
      await this.carts.removeItem(item.id);
    } else {
      assertStock(size, input.quantity);
      await this.carts.updateItem(item.id, { quantity: input.quantity, sizeId });
    }
    return this.refresh(userId, item.cartId);
  }

  async removeItem(userId: number, itemId: number): Promise<Cart> {
    const item = await this.getOwnItem(userId, itemId);
    await this.carts.removeItem(item.id);
    return this.refresh(userId, item.cartId);
  }

  private async refresh(userId: number, cartId: number): Promise<Cart> {
    await this.carts.markActive(cartId, this.now());
    await this.carts.refreshTotal(cartId);
    return (await this.carts.findByUser(userId)) as Cart;
  }

  private async getOwnItem(userId: number, itemId: number): Promise<CartItemRef> {
    const item = await this.carts.findItem(itemId);
    // Another user's item is reported as missing so ids cannot be probed.
    if (!item || item.ownerId !== userId) throw new NotFoundError("Cart item");
    return item;
  }

  private async getSellableProduct(productId: number): Promise<Product> {
    const product = await this.products.findById(productId);
    if (!product || product.status === "archived") throw new NotFoundError("Product");
    if (!isPurchasable(product)) throw new BusinessRuleError("Product is sold out");
    return product;
  }
}

function resolveSize(product: Product, sizeName?: string): ProductSize | null {
  if (product.sizes.length === 0) return null;
  if (!sizeName) throw new ValidationError("A size is required for this product");
  const size = product.sizes.find((candidate) => candidate.name.toLowerCase() === sizeName.trim().toLowerCase());
  if (!size) throw new NotFoundError("Size");
  return size;
}

function currentSize(product: Product, item: CartItemRef): ProductSize | null {
  return product.sizes.find((size) => size.id === item.sizeId) ?? null;
}

function assertStock(size: ProductSize | null, quantity: number): void {
  if (size && quantity > size.stock) {
    throw new BusinessRuleError(`Only ${size.stock} units available for size ${size.name}`);
  }
}
