/**
 * - `available`: on sale with stock.
 * - `sold_out`: on sale but every size is at zero (derived from stock, never set by hand).
 * - `archived`: taken off sale by an admin; past orders still reference it.
 */
export type ProductStatus = "available" | "sold_out" | "archived";

export interface ProductSize {
  id: number;
  name: string;
  stock: number;
}

export const PRODUCT_CATEGORIES = ["lentes", "joyeria", "relojes", "perfumes", "billeteras", "camisetas"] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface Product {
  id: number;
  name: string;
  description: string;
  category: ProductCategory;
  /** Shown in "Los favoritos" on the home page. */
  featured: boolean;
  /** Kilos of one unit, used for Cargo Trans pricing. */
  weightKg: number;
  price: number;
  manufacturingCost: number;
  status: ProductStatus;
  publishedAt: Date | null;
  images: string[];
  sizes: ProductSize[];
}

export interface SizeInput {
  name: string;
  stock: number;
}

export interface ProductData {
  name: string;
  description: string;
  category: ProductCategory;
  featured: boolean;
  weightKg: number;
  price: number;
  manufacturingCost: number;
  archived: boolean;
  images: string[];
  sizes: SizeInput[];
}

export interface InventorySummary {
  total: number;
  available: number;
  soldOut: number;
  archived: number;
}

export const MAX_PRODUCT_IMAGES = 10;

/** A product is sold out when it has sizes and none has stock. Archived wins over both. */
export function deriveProductStatus(stocks: number[], archived: boolean): ProductStatus {
  if (archived) return "archived";
  return stocks.length > 0 && stocks.every((stock) => stock <= 0) ? "sold_out" : "available";
}

export const isPurchasable = (product: Pick<Product, "status">): boolean => product.status === "available";
