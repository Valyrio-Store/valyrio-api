import { describe, expect, it } from "vitest";
import { createProductSchema, updateProductSchema } from "../src/modules/products/presentation/product.schemas";

const base = { name: "Perfume", description: "Frasco de 100 ml", price: "450", sizes: '[{"name":"100 ml","stock":3}]' };

describe("product category", () => {
  it("is optional and accepts the store's categories", () => {
    expect(createProductSchema.parse(base).category).toBeUndefined();
    expect(createProductSchema.parse({ ...base, category: "perfumes" }).category).toBe("perfumes");
    expect(updateProductSchema.parse({ ...base, category: "billeteras" }).category).toBe("billeteras");
  });

  it("rejects an unknown category", () => {
    expect(() => createProductSchema.parse({ ...base, category: "autos" })).toThrow();
  });
});

describe("product featured flag", () => {
  it("is optional and accepts multipart booleans", () => {
    expect(createProductSchema.parse(base).featured).toBeUndefined();
    expect(createProductSchema.parse({ ...base, featured: "true" }).featured).toBe(true);
    expect(updateProductSchema.parse({ ...base, featured: "false" }).featured).toBe(false);
  });
});
