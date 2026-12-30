import { Prisma, PrismaClient } from "@prisma/client";
import {
  deriveProductStatus,
  InventorySummary,
  Product,
  ProductCategory,
  ProductData,
  SizeInput,
} from "../domain/product";
import { ProductFilter, ProductRepository } from "../domain/product.repository";
import { DB_STATUS, toProductStatus } from "./product-status";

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
  category: record.category as ProductCategory,
  featured: record.featured,
  weightKg: record.weightKg.toNumber(),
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
      where: filter.status ? { status: DB_STATUS[filter.status] } : { status: { not: DB_STATUS.archived } },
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
        category: data.category,
        featured: data.featured,
        weightKg: data.weightKg,
        price: data.price,
        manufacturingCost: data.manufacturingCost,
        status: DB_STATUS[deriveProductStatus(data.sizes.map((size) => size.stock), data.archived)],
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
          category: data.category,
          featured: data.featured,
          weightKg: data.weightKg,
          price: data.price,
          manufacturingCost: data.manufacturingCost,
        },
      });
      await syncSizes(tx, id, data.sizes);
      const stocks = (await tx.size.findMany({ where: { productId: id }, select: { stock: true } })).map((size) => size.stock);
      await tx.product.update({ where: { id }, data: { status: DB_STATUS[deriveProductStatus(stocks, data.archived)] } });
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.productImage.createMany({ data: data.images.map((url) => ({ url, productId: id })) });
    });
    return (await this.findById(id)) as Product;
  }

  async setArchived(id: number, archived: boolean): Promise<void> {
    const sizes = await this.db.size.findMany({ where: { productId: id }, select: { stock: true } });
    const status = deriveProductStatus(sizes.map((size) => size.stock), archived);
    await this.db.product.update({ where: { id }, data: { status: DB_STATUS[status] } });
  }

  async inventorySummary(): Promise<InventorySummary> {
    const groups = await this.db.product.groupBy({ by: ["status"], _count: { _all: true } });
    const summary = { total: 0, available: 0, soldOut: 0, archived: 0 };
    for (const group of groups) {
      const count = group._count._all;
      const status = toProductStatus(group.status);
      if (status === "archived") summary.archived += count;
      else {
        summary.total += count;
        if (status === "sold_out") summary.soldOut += count;
        else summary.available += count;
      }
    }
    return summary;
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
