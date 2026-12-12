import { Prisma } from "@prisma/client";
import { deriveProductStatus, ProductStatus } from "../domain/product";

// Values stored in PRODUCTOS.estado (kept from the previous system).
export const DB_STATUS: Record<ProductStatus, string> = {
  available: "Disponible",
  sold_out: "Agotado",
  archived: "Archivado",
};

export const toProductStatus = (value: string): ProductStatus => {
  const normalized = value.toLowerCase();
  if (normalized === "agotado") return "sold_out";
  if (normalized === "archivado") return "archived";
  return "available";
};

/** Re-derives `available`/`sold_out` after stock changed. Archived products stay archived. */
export async function syncProductStatuses(tx: Prisma.TransactionClient, productIds: number[]): Promise<void> {
  for (const id of new Set(productIds)) {
    const product = await tx.product.findUnique({ where: { id }, select: { status: true, sizes: { select: { stock: true } } } });
    if (!product) continue;
    const archived = toProductStatus(product.status) === "archived";
    const next = DB_STATUS[deriveProductStatus(product.sizes.map((size) => size.stock), archived)];
    if (next !== product.status) await tx.product.update({ where: { id }, data: { status: next } });
  }
}
