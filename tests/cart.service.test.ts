import { beforeEach, describe, expect, it } from "vitest";
import { CartService } from "../src/modules/cart/application/cart.service";
import { Cart, CartItemRef, cartTotal } from "../src/modules/cart/domain/cart";
import { CartRepository } from "../src/modules/cart/domain/cart.repository";
import { Product } from "../src/modules/products/domain/product";
import { ProductRepository } from "../src/modules/products/domain/product.repository";
import { BusinessRuleError, NotFoundError, ValidationError } from "../src/shared/domain/errors";

const ring: Product = {
  id: 1,
  name: "Ring",
  description: "Silver 925",
  category: "joyeria",
  featured: false,
  weightKg: 0.5,
  price: 100,
  manufacturingCost: 40,
  status: "available",
  publishedAt: null,
  images: ["a.png", "b.png"],
  sizes: [
    { id: 10, name: "M", stock: 3 },
    { id: 11, name: "L", stock: 1 },
  ],
};

class InMemoryCarts implements CartRepository {
  items: (CartItemRef & { cartId: number })[] = [];
  totals = new Map<number, number>();
  private nextId = 1;

  constructor(private readonly products: Product[]) {}

  async ensureForUser(userId: number) {
    return userId; // one cart per user, same id
  }
  async findByUser(userId: number): Promise<Cart> {
    const items = this.items
      .filter((item) => item.cartId === userId)
      .map((item) => {
        const product = this.products.find((candidate) => candidate.id === item.productId)!;
        const size = product.sizes.find((candidate) => candidate.id === item.sizeId);
        return {
          id: item.id,
          productId: item.productId,
          name: product.name,
          description: product.description,
          unitPrice: product.price,
          quantity: item.quantity,
          lineTotal: product.price * item.quantity,
          size: size ? { id: size.id, name: size.name } : null,
          imageUrl: null,
          hoverImageUrl: null,
        };
      });
    return { id: userId, items, total: cartTotal(items) };
  }
  async findItem(itemId: number) {
    return this.items.find((item) => item.id === itemId) ?? null;
  }
  async findItemFor(cartId: number, productId: number, sizeId: number | null) {
    return this.items.find((i) => i.cartId === cartId && i.productId === productId && i.sizeId === sizeId) ?? null;
  }
  async addItem(cartId: number, productId: number, sizeId: number | null, quantity: number) {
    this.items.push({ id: this.nextId++, cartId, ownerId: cartId, productId, sizeId, quantity });
  }
  async updateItem(itemId: number, changes: { quantity: number; sizeId: number | null }) {
    Object.assign(this.items.find((item) => item.id === itemId)!, changes);
  }
  async removeItem(itemId: number) {
    this.items = this.items.filter((item) => item.id !== itemId);
  }
  activity = new Map<number, Date>();
  async markActive(cartId: number, at: Date) {
    this.activity.set(cartId, at);
  }
  async refreshTotal(cartId: number) {
    this.totals.set(cartId, (await this.findByUser(cartId)).total);
  }
}

describe("CartService", () => {
  let product: Product;
  let carts: InMemoryCarts;
  let service: CartService;

  beforeEach(() => {
    product = structuredClone(ring);
    carts = new InMemoryCarts([product]);
    const products = { findById: async (id: number) => (id === product.id ? product : null) } as ProductRepository;
    service = new CartService(carts, products);
  });

  it("adds an item and computes the total", async () => {
    const cart = await service.addItem(1, { productId: 1, quantity: 2, size: "M" });
    expect(cart.items).toHaveLength(1);
    expect(cart.total).toBe(200);
  });

  it("merges the same product and size into one line", async () => {
    await service.addItem(1, { productId: 1, quantity: 1, size: "m" });
    const cart = await service.addItem(1, { productId: 1, quantity: 2, size: "M" });
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBe(3);
  });

  it("does not let the cart exceed the stock of a size", async () => {
    await service.addItem(1, { productId: 1, quantity: 3, size: "M" });
    await expect(service.addItem(1, { productId: 1, quantity: 1, size: "M" })).rejects.toBeInstanceOf(BusinessRuleError);
  });

  it("requires a size when the product has sizes, and knows which exist", async () => {
    await expect(service.addItem(1, { productId: 1, quantity: 1 })).rejects.toBeInstanceOf(ValidationError);
    await expect(service.addItem(1, { productId: 1, quantity: 1, size: "XXL" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses sold out and unknown products", async () => {
    product.status = "sold_out";
    await expect(service.addItem(1, { productId: 1, quantity: 1, size: "M" })).rejects.toBeInstanceOf(BusinessRuleError);
    await expect(service.addItem(1, { productId: 99, quantity: 1 })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("sets a new quantity on an item", async () => {
    await service.addItem(1, { productId: 1, quantity: 1, size: "M" });
    const cart = await service.updateItem(1, 1, { quantity: 3 });
    expect(cart.items[0].quantity).toBe(3);
    await expect(service.updateItem(1, 1, { quantity: 4 })).rejects.toBeInstanceOf(BusinessRuleError);
  });

  it("merges lines when an item changes to a size already in the cart", async () => {
    product.sizes[1].stock = 5;
    await service.addItem(1, { productId: 1, quantity: 1, size: "M" });
    await service.addItem(1, { productId: 1, quantity: 1, size: "L" });

    const cart = await service.updateItem(1, 1, { quantity: 1, size: "L" });
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({ quantity: 2, size: { name: "L" } });
  });

  it("rejects the merge when it would exceed the stock of that size", async () => {
    await service.addItem(1, { productId: 1, quantity: 1, size: "M" });
    await service.addItem(1, { productId: 1, quantity: 1, size: "L" }); // L has 1 unit
    await expect(service.updateItem(1, 1, { quantity: 1, size: "L" })).rejects.toBeInstanceOf(BusinessRuleError);
    expect((await service.getCart(1)).items).toHaveLength(2);
  });

  it("hides other users' items", async () => {
    await service.addItem(1, { productId: 1, quantity: 1, size: "M" });
    await expect(service.updateItem(2, 1, { quantity: 1 })).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.removeItem(2, 1)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("removes an item", async () => {
    await service.addItem(1, { productId: 1, quantity: 1, size: "M" });
    const cart = await service.removeItem(1, 1);
    expect(cart.items).toEqual([]);
    expect(cart.total).toBe(0);
  });
});

describe("cart activity and emails", () => {
  it("records activity and tells the customer when a product is added", async () => {
    const product = structuredClone(ring);
    const carts = new InMemoryCarts([product]);
    const products = { findById: async (id: number) => (id === product.id ? product : null) } as ProductRepository;
    const announced: unknown[] = [];
    const notifier = {
      welcome: async () => undefined,
      cartItemAdded: async (userId: number, item: unknown) => void announced.push({ userId, item }),
      orderPlaced: async () => undefined,
      orderStatusChanged: async () => undefined,
    };
    const at = new Date("2026-12-20T10:00:00Z");
    const service = new CartService(carts, products, notifier, () => at);

    await service.addItem(1, { productId: 1, quantity: 2, size: "M" });

    expect(carts.activity.get(1)).toEqual(at);
    expect(announced).toHaveLength(1);
    expect(announced[0]).toMatchObject({ userId: 1, item: { name: product.name, quantity: 2, size: "M" } });
  });
});
