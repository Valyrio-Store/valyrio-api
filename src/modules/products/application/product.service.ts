import { FileStorage, UploadedFile } from "../../../shared/application/file-storage";
import { AuthUser, isAdmin } from "../../../shared/domain/auth-user";
import { ForbiddenError, NotFoundError, ValidationError } from "../../../shared/domain/errors";
import { InventorySummary, MAX_PRODUCT_IMAGES, Product, ProductCategory, ProductStatus, SizeInput } from "../domain/product";
import { ProductRepository } from "../domain/product.repository";

export interface ProductInput {
  name: string;
  description: string;
  category?: ProductCategory;
  featured?: boolean;
  weightKg?: number;
  price: number;
  manufacturingCost?: number;
  archived?: boolean;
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

  /** The public catalog. Only admins can look at archived products. */
  list(requester: AuthUser | undefined, status?: ProductStatus): Promise<Product[]> {
    if (status === "archived" && !(requester && isAdmin(requester))) throw new ForbiddenError();
    return this.products.list({ status });
  }

  async getById(requester: AuthUser | undefined, id: number): Promise<Product> {
    const product = await this.products.findById(id);
    const canSeeArchived = requester ? isAdmin(requester) : false;
    if (!product || (product.status === "archived" && !canSeeArchived)) throw new NotFoundError("Product");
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
        category: input.category ?? "joyeria",
        featured: input.featured ?? false,
        weightKg: input.weightKg ?? 0,
        price: input.price,
        manufacturingCost: input.manufacturingCost ?? 0,
        archived: input.archived ?? false,
        sizes: input.sizes,
        images: urls,
      },
      this.now(),
    );
  }

  async update(id: number, input: UpdateProductInput, newImages: UploadedFile[]): Promise<Product> {
    const current = await this.getAny(id);
    assertUniqueSizes(input.sizes);

    const kept = (input.keepImages ?? current.images).filter((url) => current.images.includes(url));
    if (kept.length + newImages.length === 0) throw new ValidationError("At least one image is required");
    assertImageCount(kept.length + newImages.length);

    const uploaded = await this.uploadAll(newImages);
    return this.products.update(id, {
      name: input.name,
      description: input.description,
      category: input.category ?? current.category,
      featured: input.featured ?? current.featured,
      weightKg: input.weightKg ?? current.weightKg,
      price: input.price,
      manufacturingCost: input.manufacturingCost ?? current.manufacturingCost,
      archived: input.archived ?? current.status === "archived",
      sizes: input.sizes,
      images: [...kept, ...uploaded],
    });
  }

  /**
   * Products are never hard-deleted because past orders reference them.
   * "Deleting" one archives it: it disappears from the store but stays in history.
   */
  async archive(id: number): Promise<void> {
    await this.getAny(id);
    await this.products.setArchived(id, true);
  }

  private async getAny(id: number): Promise<Product> {
    const product = await this.products.findById(id);
    if (!product) throw new NotFoundError("Product");
    return product;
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
