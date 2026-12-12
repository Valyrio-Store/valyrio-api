import { FileStorage, UploadedFile } from "../../../shared/application/file-storage";
import { NotFoundError, ValidationError } from "../../../shared/domain/errors";
import { InventorySummary, MAX_PRODUCT_IMAGES, Product, ProductStatus, SizeInput } from "../domain/product";
import { ProductFilter, ProductRepository } from "../domain/product.repository";

export interface ProductInput {
  name: string;
  description: string;
  price: number;
  manufacturingCost?: number;
  status?: ProductStatus;
  sizes: SizeInput[];
}

export interface UpdateProductInput extends ProductInput {
  /** Image URLs already stored that must be kept, in display order. */
  keepImages?: string[];
}

export class ProductService {
  constructor(
    private readonly products: ProductRepository,
    private readonly storage: FileStorage,
    private readonly bucket: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  list(filter?: ProductFilter): Promise<Product[]> {
    return this.products.list(filter);
  }

  async getById(id: number): Promise<Product> {
    const product = await this.products.findById(id);
    if (!product) throw new NotFoundError("Product");
    return product;
  }

  inventorySummary(): Promise<InventorySummary> {
    return this.products.inventorySummary();
  }

  async create(input: ProductInput, images: UploadedFile[]): Promise<Product> {
    if (images.length === 0) throw new ValidationError("At least one image is required");
    assertImageCount(images.length);
    assertUniqueSizes(input.sizes);

    const urls = await this.uploadAll(images);
    return this.products.create(
      {
        name: input.name,
        description: input.description,
        price: input.price,
        manufacturingCost: input.manufacturingCost ?? 0,
        status: input.status ?? "available",
        sizes: input.sizes,
        images: urls,
      },
      this.now(),
    );
  }

  async update(id: number, input: UpdateProductInput, newImages: UploadedFile[]): Promise<Product> {
    const current = await this.getById(id);
    assertUniqueSizes(input.sizes);

    const kept = (input.keepImages ?? current.images).filter((url) => current.images.includes(url));
    if (kept.length + newImages.length === 0) throw new ValidationError("At least one image is required");
    assertImageCount(kept.length + newImages.length);

    const uploaded = await this.uploadAll(newImages);
    return this.products.update(id, {
      name: input.name,
      description: input.description,
      price: input.price,
      manufacturingCost: input.manufacturingCost ?? current.manufacturingCost,
      status: input.status ?? current.status,
      sizes: input.sizes,
      images: [...kept, ...uploaded],
    });
  }

  /**
   * Products are never hard-deleted because past orders reference them.
   * Deleting one takes it off sale.
   */
  async remove(id: number): Promise<void> {
    await this.getById(id);
    await this.products.setStatus(id, "sold_out");
  }

  private uploadAll(files: UploadedFile[]): Promise<string[]> {
    return Promise.all(files.map((file) => this.storage.upload(this.bucket, file)));
  }
}

function assertImageCount(count: number): void {
  if (count > MAX_PRODUCT_IMAGES) {
    throw new ValidationError(`A product can have at most ${MAX_PRODUCT_IMAGES} images`);
  }
}

function assertUniqueSizes(sizes: SizeInput[]): void {
  const names = sizes.map((size) => size.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) throw new ValidationError("Size names must be unique");
}
