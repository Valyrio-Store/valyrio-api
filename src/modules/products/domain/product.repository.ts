import { InventorySummary, Product, ProductData, ProductStatus } from "./product";

export interface ProductFilter {
  status?: ProductStatus;
}

export interface ProductRepository {
  list(filter?: ProductFilter): Promise<Product[]>;
  findById(id: number): Promise<Product | null>;
  create(data: ProductData, publishedAt: Date): Promise<Product>;
  update(id: number, data: ProductData): Promise<Product>;
  setStatus(id: number, status: ProductStatus): Promise<void>;
  inventorySummary(): Promise<InventorySummary>;
}
