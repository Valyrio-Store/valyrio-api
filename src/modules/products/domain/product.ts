export type ProductStatus = "available" | "sold_out";

export interface ProductSize {
  id: number;
  name: string;
  stock: number;
}

export interface Product {
  id: number;
  name: string;
  description: string;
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
  price: number;
  manufacturingCost: number;
  status: ProductStatus;
  images: string[];
  sizes: SizeInput[];
}

export interface InventorySummary {
  total: number;
  available: number;
  soldOut: number;
}

export const MAX_PRODUCT_IMAGES = 10;
