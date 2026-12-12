import { Prisma, PrismaClient } from "@prisma/client";
import { InventorySummary, Product, ProductData, ProductStatus, SizeInput } from "../domain/product";
import { ProductFilter, ProductRepository } from "../domain/product.repository";

const DB_STATUS: Record<ProductStatus, string> = { available: "Disponible", sold_out: "Agotado" };
export const toProductStatus = (value: string): ProductStatus =>
  value.toLowerCase() === DB_STATUS.sold_out.toLowerCase() ? "sold_out" : "available";

const productInclude = {
  sizes: { orderBy: { id: "asc" } },
  images: { orderBy: { id: "asc" } },
  registrations: { orderBy: { date: "asc" }, take: 1 },
} satisfies Prisma.ProductInclude;

type ProductRecord = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

const toProduct = (record: ProductRecord): Product => ({
  id: record.id,
  name: record.name,
  description: record.description,
  price: record.price.toNumber(),
  manufacturingCost: record.manufacturingCost.toNumber(),
  status: toProductStatus(record.status),
  publishedAt: record.registrations[0]?.date ?? null,
  images: record.images.map((image) => image.url),
  sizes: record.sizes.map((size) => ({ id: size.id, name: size.name, stock: size.stock })),
});

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly db: PrismaClient) {}

  async list(filter: ProductFilter = {}): Promise<Product[]> {
    const records = await this.db.product.findMany({
      where: filter.status ? { status: DB_STATUS[filter.status] } : undefined,
      include: productInclude,
      orderBy: { id: "desc" },
    });
    return records.map(toProduct);
  }

  async findById(id: number): Promise<Product | null> {
    const record = await this.db.product.findUnique({ where: { id }, include: productInclude });
    return record && toProduct(record);
  }

  async create(data: ProductData, publishedAt: Date): Promise<Product> {
    const record = await this.db.product.create({
      data: {
        name: data.name,
        description: data.description,
        price: data.price,
        manufacturingCost: data.manufacturingCost,
        status: DB_STATUS[data.status],
        sizes: { create: data.sizes.map((size) => ({ name: size.name, stock: size.stock })) },
        images: { create: data.images.map((url) => ({ url })) },
        registrations: { create: { date: publishedAt } },
      },
      include: productInclude,
    });
    return toProduct(record);
  }

  async update(id: number, data: ProductData): Promise<Product> {
    await this.db.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          name: data.name,
          description: data.description,
          price: data.price,
          manufacturingCost: data.manufacturingCost,
          status: DB_STATUS[data.status],
        },
      });
      await syncSizes(tx, id, data.sizes);
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.productImage.createMany({ data: data.images.map((url) => ({ url, productId: id })) });
    });
    return (await this.findById(id)) as Product;
  }

  async setStatus(id: number, status: ProductStatus): Promise<void> {
    await this.db.product.update({ where: { id }, data: { status: DB_STATUS[status] } });
  }

  async inventorySummary(): Promise<InventorySummary> {
    const groups = await this.db.product.groupBy({ by: ["status"], _count: { _all: true } });
    let available = 0;
    let soldOut = 0;
    for (const group of groups) {
      if (toProductStatus(group.status) === "sold_out") soldOut += group._count._all;
      else available += group._count._all;
    }
    return { total: available + soldOut, available, soldOut };
  }
}

/**
 * Updates sizes in place, matching by name. Sizes referenced by carts or
 * orders cannot be deleted, so removed ones keep their row with zero stock.
 */
async function syncSizes(tx: Prisma.TransactionClient, productId: number, sizes: SizeInput[]): Promise<void> {
  const existing = await tx.size.findMany({
    where: { productId },
    include: { _count: { select: { cartItems: true, orderItems: true } } },
  });
  const byName = new Map(existing.map((size) => [size.name.trim().toLowerCase(), size]));

  for (const size of sizes) {
    const match = byName.get(size.name.trim().toLowerCase());
    if (match) {
      await tx.size.update({ where: { id: match.id }, data: { name: size.name, stock: size.stock } });
      byName.delete(size.name.trim().toLowerCase());
    } else {
      await tx.size.create({ data: { productId, name: size.name, stock: size.stock } });
    }
  }

  for (const removed of byName.values()) {
    if (removed._count.cartItems + removed._count.orderItems === 0) {
      await tx.size.delete({ where: { id: removed.id } });
    } else {
      await tx.size.update({ where: { id: removed.id }, data: { stock: 0 } });
    }
  }
}
