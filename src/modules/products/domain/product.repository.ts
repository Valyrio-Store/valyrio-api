import { InventorySummary, Product, ProductData, ProductStatus } from "./product";

export interface ProductFilter {
  /** Without a status, archived products are left out. */
  status?: ProductStatus;
}

export interface ProductRepository {
  list(filter?: ProductFilter): Promise<Product[]>;
  findById(id: number): Promise<Product | null>;
  create(data: ProductData, publishedAt: Date): Promise<Product>;
  update(id: number, data: ProductData): Promise<Product>;
  setArchived(id: number, archived: boolean): Promise<void>;
  inventorySummary(): Promise<InventorySummary>;
}
